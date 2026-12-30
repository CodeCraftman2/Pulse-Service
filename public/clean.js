const validText = (s) => typeof s === 'string' && s.trim() && s.length <= 100
const count = (n) => Number.isSafeInteger(n) && n >= 0
const key = (r) => JSON.stringify([r.service, r.date])

function validate(raw, index) {
  const fail = (msg) => { throw Error('Row ' + (index + 1) + ': ' + msg) }
  const { date, service, region, requests, errors, event } = raw ?? {}
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
    fail('Expected a real date in YYYY-MM-DD format.')
  if (!validText(service) || !validText(region))
    fail('Provide a service and region of up to 100 characters each.')
  if (!count(requests) || !count(errors) || errors > requests)
    fail('Use whole counts with 0 ≤ errors ≤ requests.')
  if (event != null && (typeof event !== 'string' || event.length > 160))
    fail('Event must be text up to 160 characters.')
  return { date, service, region: region.trim(), requests, errors,
    cost_usd: raw.cost_usd, p95_ms: raw.p95_ms,
    ...(event?.trim() ? {event: event.trim()} : {}) }
}

// A new daily report replaces the same service-day. Keep existing notes
// unless the incoming row supplies a new event.
export function clean(input, previous = []) {
  if (!Array.isArray(input) || !input.length || input.length > 10000)
    throw Error('Choose a JSON array of 1–10,000 service records.')
  const records = new Map(previous.map(r => [key(r), r]))
  const regions = new Map(previous.map(r => [r.service, r.region]))
  const issues = [], seen = new Set()
  const variant = r => r.service !== r.service.trim().toLowerCase()
  for (const raw of input.map(validate).sort((a,b) => variant(a) - variant(b))) {
    const row = { ...raw, service: raw.service.trim().toLowerCase() }
    const { date, service, region } = row
    if (regions.has(service) && regions.get(service) !== region)
      throw Error('Only one region per service is supported. Check ' + service + '.')
    regions.set(service, region)
    const note = (type, message) => issues.push({ date, service: raw.service, type, message })
    const id = key(row)
    if (seen.has(id)) {
      note('Duplicate', 'Kept the first canonical entry for this service and day.')
      continue
    }
    seen.add(id)
    const prior = records.get(id)
    if (prior) {
      note('Updated', 'Replaced the previous report for this service and day.')
      if (!row.event && prior.event) row.event = prior.event
    }
    records.set(id, row)
  }
  const rows = [...records.values()]
  const services = [...regions.keys()].sort()
  const reported = [...new Set(rows.map(r => r.date))].sort()
  const first = Date.parse(reported[0])
  const length = 1 + (Date.parse(reported.at(-1)) - first) / 86400000
  if (length > 366 || services.length > 100 || services.length * length > 10000)
    throw Error('Select a smaller snapshot (366 days, 100 services and 10,000 service-days maximum).')
  const dates = Array.from({length}, (_, i) =>
    new Date(first + i * 86400000).toISOString().slice(0, 10))
  for (const row of rows) {
    const {date, service} = row
    for (const [field, type] of [['cost_usd', 'Cost'], ['p95_ms', 'Latency']]) {
      if (!Number.isFinite(row[field]) || row[field] < 0) {
        row[field] = null
        issues.push({date, service, type, message: type + ' missing or invalid. Other metrics retained.'})
      }
    }
  }
  for (const date of dates) {
    for (const service of services) {
      if (!records.has(key({service, date})))
        issues.push({ date, service, type: 'Missing day', message: 'Missing daily record. No values inferred.' })
    }
  }
  return {rows, services, dates, issues: issues.sort((a,b) => a.date.localeCompare(b.date)),
    sourceCount: input.length, merged: previous.length > 0}
}

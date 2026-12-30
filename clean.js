export function clean(input) {
  const rows = [],
    issues = [],
    seen = new Set()
  // Prefer a consistently lowercase source over a conflicting case variant.
  const variant = (r) => r.service !== r.service.trim().toLowerCase()
  for (const raw of [...input].sort((a, b) => variant(a) - variant(b))) {
    const row = { ...raw, service: raw.service.trim().toLowerCase() }
    const { date, service, region } = row
    const note = (message) =>
      issues.push({ date, service: raw.service, message })
    const key = JSON.stringify([date, service, region])
    if (seen.has(key)) {
      note(
        'Duplicate or conflicting record excluded. Kept the first canonical entry.',
      )
      continue
    }
    seen.add(key)
    if (!Number.isFinite(row.cost_usd) || row.cost_usd < 0) {
      row.cost_usd = null
      note('Cost excluded pending confirmation of a possible credit.')
    }
    if (!Number.isFinite(row.p95_ms) || row.p95_ms < 0) {
      row.p95_ms = null
      note('Latency unavailable. Other metrics retained.')
    }
    rows.push(row)
  }
  const dates = new Set(rows.map((r) => r.date))
  const services = [...new Set(rows.map((r) => r.service))].sort()
  for (const date of dates) {
    for (const service of services) {
      if (!rows.some((r) => r.date === date && r.service === service))
        issues.push({
          date,
          service,
          message: 'Missing daily record. No values inferred.',
        })
    }
  }
  return {
    rows,
    services,
    dates: [...dates].sort(),
    issues: issues.sort((a, b) => a.date.localeCompare(b.date)),
  }
}

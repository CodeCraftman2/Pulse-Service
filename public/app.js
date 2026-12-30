import { clean } from './clean.js'
import { totals, watchlist, simulate } from './metrics.js'

const escapeHTML = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

const $ = (id) => document.getElementById(id)
const number = (n) => n.toLocaleString('en-US')
const money = (n) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const percent = (n) => n.toFixed(2) + '%'
const day = (d) =>
  new Date(d + 'T00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
const metrics = {
  requests: {
    title: 'Total requests',
    tab: 'Requests',
    color: '#315cf6',
    text: number,
  },
  rate: {
    title: 'Error rate',
    tab: 'Error rate',
    color: '#f06446',
    text: percent,
  },
  cost: { title: 'Known cost', tab: 'Cost', color: '#089d83', text: money },
}
const days = (n) => n + (n === 1 ? ' day' : ' days')
const format = (key, value) => (value == null ? '—' : metrics[key].text(value))
let data, dates, rows, daily, services, from, to
let active = 'rate',
  sortBy = 'rate',
  direction = -1
const incomplete = (sums, key) =>
  key === 'cost' ? sums.missingCost : sums.partial
const service = $('service'),
  start = $('start'),
  end = $('end'),
  plot = $('plot')

function render() {
  start.max = to
  end.min = from
  dates = data.dates.filter((d) => d >= from && d <= to)
  rows = data.rows.filter(
    (r) =>
      dates.includes(r.date) && (!service.value || service.value === r.service),
  )
  const names = service.value ? [service.value] : data.services
  const expected = names.length * dates.length
  services = names.map((name) => ({
    name,
    ...totals(
      rows.filter((r) => r.service === name),
      dates.length,
    ),
  }))
  daily = dates.map((date) => ({
    date,
    ...totals(
      rows.filter((r) => r.date === date),
      names.length,
    ),
  }))
  $('scope').textContent =
    `${service.value || names.length + (names.length === 1 ? ' service' : ' services')} · ${days(dates.length)} · ${rows.length} of ${expected} records`
  const sums = totals(rows, expected)
  const reported = daily.filter((d) => d.requests != null).length
  const details = {
    requests: rows.length
      ? number(Math.round(sums.requests / reported)) + ' avg. per reported day'
      : 'No records',
    rate: rows.length ? number(sums.errors) + ' errors' : 'No records',
    cost: `${sums.knownCosts} of ${expected} costs reported`,
  }
  $('cards').innerHTML = Object.entries(metrics)
    .map(
      ([key, { title }]) => `<article class="card">
      <div class="label">${title}${incomplete(sums, key) ? ' *' : ''}</div>
      <div class="value">${format(key, sums[key])}</div><small>${details[key]}</small></article>`,
    )
    .join('')
  annotations()
  scenario(sums)
  draw()
  attention()
  table()
}

function attention() {
  const comparisons = watchlist(rows, dates)
  const change = comparisons[0]
  const alert = change?.delta >= 0.5
  let content = '<h2>Error rate comparison</h2>'
  if (!change)
    content +=
      rows.length ? '<p>' + number(totals(rows).errors) + ' reported errors. Compare two complete days with traffic to spot a change.</p>' : '<p>No reports in this selection. Check data quality.</p>'
  else {
    const { name, size, before, after, delta } = change
    const recent = rows.filter((r) => dates.slice(-size).includes(r.date))
    const current = totals(recent.filter(r => r.service === name))
    const { avoided } = simulate(current.requests, current.errors, before)
    const impact = number(avoided) + ' estimated extra errors at current traffic versus the previous rate. Review events from ' + day(dates.at(-size)) + ' onward.'
    content += '<h3 class="row">' + escapeHTML(name) + '<span class="delta">' +
      (delta > 0 ? '+' : '') + delta.toFixed(2) + ' pp</span></h3>'
    content += '<p>' + (alert ? impact : 'No increase of 0.50 percentage points or more among comparable services.') + '</p>'
    content += '<small>' + comparisons.length + ' of ' + services.length + ' services compared · ' +
      comparisons.filter(c => c.delta >= 0.5).length + ' flagged</small>'
    const bar = (
      label,
      n,
      color,
    ) => `<div class="row compare">${label}<strong>${percent(n)}</strong></div>
      <div class="bar"><div style="width:${(100 * n) / Math.max(before, after, 0.01)}%;background:${color}"></div></div>`
    content +=
      bar('Previous ' + days(size), before, '#b7c4db') +
      bar('Last ' + days(size), after, alert ? '#fa8057' : '#315cf6')
  }
  if (service.value || change)
    content += `<button class="action">${service.value ? 'View all services' : 'Inspect ' + escapeHTML(change.name)} →</button>`
  $('watch').innerHTML = content
  const action = document.querySelector('.action')
  if (action)
    action.onclick = () => {
      service.value = service.value ? '' : change.name
      active = 'rate'
      service.onchange()
      document.querySelector('.heading').scrollIntoView({ block: 'nearest' })
    }
}

const columns = {
  name: 'Service',
  requests: 'Requests',
  errors: 'Errors',
  rate: 'Error rate',
  peak: 'Peak p95',
  cost: 'Cost (USD)',
}
function table() {
  document.querySelector('thead').innerHTML =
    '<tr>' +
    Object.entries(columns)
      .map(
        ([key, title]) =>
          `<th aria-sort="${sortBy !== key ? 'none' : direction === 1 ? 'ascending' : 'descending'}"><button data-key="${key}">${title} ${key !== sortBy ? '↕' : direction === 1 ? '↑' : '↓'}</button></th>`,
      )
      .join('') +
    '</tr>'
  const filtered = services.filter((s) =>
    s.name.includes($('query').value.trim().toLowerCase()),
  )
  filtered.sort((a, b) => {
    const x = a[sortBy],
      y = b[sortBy]
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    return direction * (sortBy === 'name' ? x.localeCompare(y) : x - y)
  })
  document.querySelector('tbody').innerHTML =
    filtered
      .map(
        (s) => `<tr><td><button class="service">${escapeHTML(s.name)}</button></td>
      <td>${format('requests', s.requests)}${s.partial ? ' *' : ''}</td><td>${format('requests', s.errors)}</td>
      <td><strong>${format('rate', s.rate)}</strong></td>
      <td>${s.peak == null ? '—' : number(s.peak) + ' ms'}${s.missingLatency ? ' *' : ''}</td>
      <td>${format('cost', s.cost)}${s.missingCost ? ' *' : ''}</td></tr>`,
      )
      .join('') || '<tr><td colspan="6">No matching services</td></tr>'
}
document.querySelector('thead').onclick = (e) => {
  const key = e.target.closest('button')?.dataset.key
  if (!key) return
  direction = key === sortBy ? -direction : key === 'name' ? 1 : -1
  sortBy = key
  table()
}
document.querySelector('tbody').onclick = (e) => {
  const button = e.target.closest('button')
  if (!button) return
  service.value = button.textContent
  service.onchange()
  window.scrollTo(0, 0)
}
$('query').oninput = table
service.onchange = () => {
  $('query').value = ''
  render()
}

let cursor = 0,
  xAt = () => 0
function graph(key, width, height) {
  const { color } = metrics[key]
  const values = daily.map((d) => d[key]).filter((v) => v != null)
  const left = 55,
    right = width - 23,
    bottom = height - 30,
    top = 10
  const x = (i) =>
    daily.length === 1
      ? (left + right) / 2
      : left + ((right - left) * i) / (daily.length - 1)
  xAt = x
  let markers = ''
  const eventDates = new Set(rows.filter(r => r.event).map(r => r.date))
  dates.forEach((date, i) => {
    if (eventDates.has(date))
      markers += '<g stroke="#7046bb"><path stroke-dasharray="4 4" d="M' + x(i) + ' 10V' + bottom + '"/><circle fill="#7046bb" cx="' + x(i) + '" cy="7" r="4"/></g>'
  })
  if (!values.length)
    return markers + '<text x="50%" y="50%" text-anchor="middle">No reported values</text>'
  const high = Math.max(...values),
    low = Math.min(...values)
  const base = Math.max(0, low - (high - low) * 0.22)
  const ceiling =
    high === low
      ? high + Math.max(0.01, high * 0.1)
      : high + (high - low) * 0.12
  const y = (v) => bottom - ((v - base) / (ceiling - base)) * (bottom - top)
  let svg = `<defs><linearGradient id="fill" x2="0%" y2="100%"><stop stop-color="${color}" stop-opacity=".21"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>`
  const label = (x, y, t, anchor) =>
    `<text x="${x}" y="${y}" fill="#69778f" text-anchor="${anchor}" font-size="12">${t}</text>`
  for (let i = 0; i <= 4; i++) {
    const n = base + ((ceiling - base) * i) / 4
    const tick =
      key === 'rate'
        ? percent(n)
        : (key === 'cost' ? '$' : '') +
          n.toLocaleString('en-US', {
            notation: 'compact',
            maximumFractionDigits: 2,
          })
    svg +=
      label(left - 10, y(n) + 4, tick, 'end') +
      `<path d="M${left} ${y(n)}H${right}" stroke="#dfe5ef" stroke-dasharray="4 4"/>`
  }
  const ticks = Math.min(
    daily.length,
    Math.max(2, Math.floor((right - left) / 82)),
  )
  for (let i = 0; i < ticks; i++) {
    const index = Math.round((i * (daily.length - 1)) / Math.max(1, ticks - 1))
    svg += label(x(index), height - 5, day(dates[index]), 'middle')
  }
  // Break a series at missing values instead of drawing a line through a gap.
  let segment = []
  daily.forEach((d, i) => {
    if (d[key] != null) segment.push([x(i), y(d[key])])
    if (!segment.length || daily[i + 1]?.[key] != null) return
    const path = 'M' + segment.join(' L')
    svg += `<path d="${path} V${bottom} H${segment[0][0]} Z" fill="url(#fill)"/>
      <path d="${path}" stroke="${color}" stroke-width="2.7" fill="none" stroke-linejoin="round"/>`
    svg += `<circle cx="${x(i)}" cy="${y(d[key])}" r="4.5" fill="${color}" stroke="white" stroke-width="2"/>`
    segment = []
  })
  daily.forEach((d, i) => {
    if (d[key] != null && incomplete(d, key))
      svg += `<circle cx="${x(i)}" cy="${y(d[key])}" r="4" stroke="${color}" fill="white" stroke-width="2"/>`
  })
  return svg + markers
}

function draw() {
  $('tabs').innerHTML = ['rate', 'requests', 'cost']
    .map(
      (key) =>
        `<button data-key="${key}" aria-pressed="${key === active}">${metrics[key].tab}</button>`,
    )
    .join('')
  plot.innerHTML = `<svg width="100%" height="100%">${graph(active, plot.clientWidth, plot.clientHeight)}</svg><div class="tip" aria-live="polite" hidden></div>`
}
$('tabs').onclick = (e) => {
  if (e.target.dataset.key) {
    active = e.target.dataset.key
    draw()
  }
}
function inspect(index) {
  cursor = Math.max(0, Math.min(index, daily.length - 1))
  const d = daily[cursor],
    tip = plot.lastElementChild
  tip.innerHTML = `${day(d.date)} · ${metrics[active].tab}<br><b>${format(active, d[active])}</b>${incomplete(d, active) ? ' (partial)' : ''}`
  for (const r of rows) {
    if (r.date === d.date && r.event)
      tip.append(document.createElement('br'), r.service + ' · ' + r.event)
  }
  tip.hidden = false
  tip.style.left =
    Math.min(xAt(cursor) + 6, plot.clientWidth - tip.offsetWidth) + 'px'
  tip.style.top = '12px'
}
plot.onpointermove = (e) => {
  const pos = e.clientX - plot.getBoundingClientRect().left
  inspect(
    daily.length === 1 ? 0 : Math.round((pos - xAt(0)) / (xAt(1) - xAt(0))),
  )
}
plot.onpointerleave = plot.onblur = () => (plot.lastElementChild.hidden = true)
plot.onfocus = () => inspect(0)
plot.onkeydown = (e) => {
  if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    inspect(cursor + (e.key === 'ArrowRight' ? 1 : -1))
  }
}

function scenario(sums) {
  $('baseline').textContent = sums.requests
    ? number(sums.errors) + ' errors across ' + number(sums.requests) + ' reported requests. Traffic stays fixed.'
    : 'No traffic in this selection.'
  const target = $('target'), slider = $('slider')
  function update() {
    const value = target.valueAsNumber
    if (!target.validity.valid) {
      $('prediction').textContent = 'Enter 0–100 with up to two decimal places.'
      return
    }
    slider.max = Math.max(5, Math.ceil(sums.rate || 0), Math.ceil(value))
    slider.value = value
    const { projected, avoided } = simulate(sums.requests, sums.errors, value)
    $('prediction').textContent = !sums.requests ? 'Select a period with requests.'
      : number(projected) + ' projected errors · ' + (avoided === 0 ? 'no change'
        : number(Math.abs(avoided)) + (avoided > 0 ? ' fewer' : ' more'))
  }
  target.oninput = update
  slider.oninput = () => {
    target.value = slider.value
    update()
  }
  update()
}

function annotations() {
  const select = $('eventRow'), input = $('eventText')
  const ordered = [...rows].sort((a,b) => b.date.localeCompare(a.date))
  const options = document.createDocumentFragment()
  const list = $('events')
  list.replaceChildren()
  ordered.forEach((r, i) => {
    const title = r.date + ' · ' + r.service
    options.append(new Option(title, i))
    if (!r.event) return
    const button = document.createElement('button')
    button.textContent = title + ' — ' + r.event
    button.onclick = () => {
      select.value = i
      select.onchange()
      inspect(dates.indexOf(r.date))
      input.focus()
    }
    list.append(button)
  })
  select.replaceChildren(options)
  select.onchange = () => { input.value = ordered[select.value]?.event || '' }
  select.onchange()
  $('eventForm').hidden = !ordered.length
  $('eventTitle').textContent = list.childElementCount + ' events' + (ordered.length ? ' · Add or edit a note' : ' · No records')
  $('eventForm').onsubmit = e => {
    e.preventDefault()
    const row = ordered[select.value]
    if (!row) return
    if (input.value.trim()) row.event = input.value.trim()
    else delete row.event
    const index = select.value
    annotations()
    draw()
    select.value = index
    select.onchange()
    inspect(dates.indexOf(row.date))
  }
}

function show(snapshot, label) {
  data = snapshot
  document.querySelector('.sub').textContent = data.demo ? 'Synthetic demo' : 'Operations console'
  $('source').textContent = label + ' · Drop JSON here · Local to this tab'
  $('mergeLabel').hidden = data.demo
  $('merge').checked = false
  $('error').textContent = ''
  $('query').value = ''
  $('annotations').open = false
  service.replaceChildren(new Option('All services', ''))
  for (const name of data.services) service.add(new Option(name, name))
  start.min = data.dates[0]
  end.max = data.dates.at(-1)
  start.value = from = start.min
  end.value = to = end.max
  const expected = data.services.length * data.dates.length
  $('coverage').textContent = data.sourceCount + (data.sourceCount === 1 ? ' incoming row' : ' incoming rows') + (data.merged ? ' merged' : '') +
    ' · ' + data.rows.length + ' of ' + expected + ' service-days reported (' +
    percent(100 * data.rows.length / expected) + ' coverage).'
  const counts = new Map()
  $('issues').replaceChildren()
  for (const issue of data.issues) {
    counts.set(issue.type, (counts.get(issue.type) || 0) + 1)
    const p = document.createElement('p')
    p.textContent = [issue.date, issue.service, issue.message].join(' · ')
    $('issues').append(p)
  }
  $('summary').textContent = [...counts].map(([type, n]) => type + ': ' + n).join(' · ') || 'No issues found.'
  $('count').textContent = data.issues.length
  $('headsUp').disabled = false
  $('notes').disabled = $('save').disabled = false
  document.querySelector('.filters').hidden = false
  $('dashboard').hidden = false
  render()
}

$('notes').onclick = () => $('quality').showModal()
start.onchange = end.onchange = () => {
  if (!start.validity.valid || !end.validity.valid) return
  from = start.value
  to = end.value
  render()
}
$('reset').onclick = () => {
  start.value = from = start.min
  end.value = to = end.max
  render()
}
$('save').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data.rows, null, 2)], {type:'application/json'}))
  link.download = 'service-usage.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

let revision = 0
async function upload(files) {
  const current = ++revision
  if (!data) $('scope').textContent = 'Upload service usage to begin.'
  const previous = $('merge').checked && !data?.demo ? data?.rows : undefined
  try {
    if (files.length !== 1 || !/\.json$/i.test(files[0].name))
      throw Error('Choose one .json file.')
    const file = files[0]
    if (file.size > 5 * 1024 * 1024) throw Error('Choose a file up to 5 MB.')
    const text = await file.text()
    if (current !== revision) return
    show(clean(JSON.parse(text), previous), (previous ? 'Merged · ' : '') + file.name)
  } catch (error) {
    if (current === revision)
      $('error').textContent = error instanceof SyntaxError ? 'Invalid JSON. Check brackets, commas and quotes.' : error.message
  }
}
$('choose').onclick = () => $('file').click()
$('file').onchange = e => {
  if (e.target.files.length) upload(e.target.files)
  e.target.value = ''
}
const drop = $('drop')
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over') }
drop.ondragleave = () => drop.classList.remove('over')
drop.ondrop = e => {
  e.preventDefault()
  drop.classList.remove('over')
  upload(e.dataTransfer.files)
}

new ResizeObserver(() => { if (daily) draw() }).observe(plot)
async function init() {
  const res = await fetch('/api/usage')
  if (!res.ok) throw Error('Usage unavailable')
  const snapshot = await res.json()
  if (revision) return
  if (snapshot.error) {
    $('scope').textContent = snapshot.error
    return
  }
  show(snapshot, snapshot.demo ? 'Synthetic demo' : 'service-usage.json')
}
init().catch(() => {
  if (!data) $('scope').textContent = 'Unable to load usage. Upload JSON to begin.'
})

// Build on demand so the brief always reflects the current file and filters.
$('headsUp').onclick = () => {
  const body = $('reportBody')
  body.replaceChildren()
  $('period').textContent = [data.demo ? 'Demo' : 'Service usage',
    service.value || 'All services', from === to ? from : from + ' to ' + to].join(' · ')
  function line(tag, text) {
    const el = document.createElement(tag)
    el.textContent = text
    body.append(el)
  }
  const expected = dates.length * services.length
  const sums = totals(rows, expected)
  const comparisons = watchlist(rows, dates)
  const flagged = comparisons.filter(c => c.delta >= 0.5)
  line('h3', !comparisons.length ? 'No comparable periods'
    : !flagged.length ? 'No alerts among comparable services'
    : flagged.length === 1 ? '1 service needs attention' : flagged.length + ' services need attention')
  if (!comparisons.length)
    line('p', 'Compare at least two consecutive days with complete reports and traffic. Merge a prior report if needed.')
  else {
    const size = comparisons[0].size
    const window = dates.slice(-size)
    line('p', 'Last ' + days(size) + ' vs. previous ' + days(size) + ' · ' +
      comparisons.length + ' of ' + services.length + ' compared · Alert threshold +0.50 pp')
    for (const c of flagged) {
      const current = totals(rows.filter(r => r.service === c.name && window.includes(r.date)))
      const extra = simulate(current.requests, current.errors, c.before).avoided
      line('p', c.name + ' · ' + percent(c.before) + ' → ' + percent(c.after) +
        ' (+' + c.delta.toFixed(2) + ' pp). ' + number(extra) +
        ' estimated extra failures at the latest traffic volume.')
    }
  }
  line('h3', 'Selected period')
  line('p', rows.length ? number(sums.requests) + ' requests · ' + number(sums.errors) +
    ' errors (' + format('rate', sums.rate) + ') · ' + format('cost', sums.cost) + ' known cost'
    : 'No reports in this selection.')
  line('p', rows.length + ' of ' + expected + ' records received · ' +
    (rows.length - sums.knownCosts) + ' missing costs · ' +
    rows.filter(r => r.p95_ms == null).length + ' missing latency values')
  const events = rows.filter(r => r.event).sort((a,b) => b.date.localeCompare(a.date))
  if (events.length) {
    line('h3', 'Recent events')
    for (const r of events.slice(0, 5))
      line('p', r.date + ' · ' + r.service + ' · ' + r.event)
  }
  line('h3', 'Next step')
  line('p', flagged.length ? 'Inspect ' + flagged[0].name + ' first. Compare the error trend with traffic and deployment times before assigning a cause.'
    : sums.partial || sums.missingCost || sums.missingLatency ? 'Check Data quality for gaps before relying on totals.'
    : comparisons.length ? 'Check again after the next daily upload.' : 'Add another day with traffic to compare error rates.')
  $('copyReport').textContent = 'Copy report'
  $('brief').showModal()
}
$('copyReport').onclick = async () => {
  const text = ['Morning heads-up', $('period').textContent, $('reportBody').innerText].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    $('copyReport').textContent = 'Copied'
  } catch {
    $('copyReport').textContent = 'Select report text to copy manually'
  }
}

import { totals, watchlist } from './metrics.js'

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
    `${service.value || names.length + ' services'} · ${days(dates.length)} · ${rows.length} of ${expected} records`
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
  draw()
  attention()
  table()
}

function attention() {
  const change = watchlist(rows, dates)[0]
  const alert = change?.delta >= 0.5
  let content = `<h2>${alert ? 'Needs attention' : 'Error rate comparison'}</h2>`
  if (!change)
    content +=
      '<p>Choose at least two days with complete coverage for a comparison.</p>'
  else {
    const { name, size, before, after, delta } = change
    const recent = rows.filter((r) => dates.slice(-size).includes(r.date))
    const failures = totals(recent.filter((r) => r.service === name)).errors
    const share = Math.round((100 * failures) / totals(recent).errors)
    const impact = `${number(failures)} errors in the last ${days(size)}${service.value ? '' : ` (${share}% of all errors)`}.`
    content += `<h3 class="row">${name}<span class="delta" title="Error rate change in percentage points">${delta > 0 ? '+' : ''}${delta.toFixed(2)} pp</span></h3>
      <p>${alert ? impact : 'No increase of 0.50 percentage points or more among comparable services.'}</p>`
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
    content += `<button class="action">${service.value ? 'View all services' : 'Inspect ' + change.name} →</button>`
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
        (s) => `<tr><td><button class="service">${s.name}</button></td>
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
  if (!values.length)
    return '<text x="50%" y="50%" text-anchor="middle">No reported values</text>'
  const left = 55,
    right = width - 23,
    bottom = height - 30,
    top = 10
  const x = (i) =>
    daily.length === 1
      ? (left + right) / 2
      : left + ((right - left) * i) / (daily.length - 1)
  const high = Math.max(...values),
    low = Math.min(...values)
  const base = Math.max(0, low - (high - low) * 0.22)
  const ceiling =
    high === low
      ? high + Math.max(0.01, high * 0.1)
      : high + (high - low) * 0.12
  const y = (v) => bottom - ((v - base) / (ceiling - base)) * (bottom - top)
  let svg = `<defs><linearGradient id="fill" x2="0%" y2="100%"><stop stop-color="${color}" stop-opacity=".21"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>`
  xAt = x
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
  return svg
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

async function init() {
  const res = await fetch('/api/usage')
  if (!res.ok) throw Error('Usage unavailable')
  data = await res.json()
  if (data.demo) {
    document.querySelector('.sub').textContent = 'Synthetic demo'
    document.querySelector('h1').textContent += ' · Demo'
  }
  $('coverage').textContent =
    `${data.sourceCount} source rows yielded ${data.rows.length} usable records across the full snapshot.`
  start.min = data.dates[0]
  end.max = data.dates.at(-1)
  start.value = from = start.min
  end.value = to = end.max
  data.services.forEach((name) => service.add(new Option(name, name)))
  $('count').textContent = data.issues.length
  $('issues').innerHTML = data.issues
    .map((i) => `<p><b>${day(i.date)} · ${i.service}</b><br>${i.message}</p>`)
    .join('')
  $('notes').disabled = false
  $('notes').onclick = () => $('quality').showModal()
  // Ignore a date while it is still being typed or falls outside the snapshot.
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
  $('dashboard').hidden = false
  render()
  new ResizeObserver(draw).observe(plot)
}
init().catch((error) => {
  $('scope').textContent = 'Unable to load usage. Refresh to retry.'
  console.error(error)
})

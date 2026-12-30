// Deterministic example for the public demo. No external data is required.
export function demo() {
  const names = [
    'catalog',
    'checkout',
    'delivery',
    'identity',
    'inbox',
    'inventory',
    'pricing',
    'storefront',
  ]
  const rows = []
  for (let day = 1; day <= 30; day++) {
    const date = '2026-10-' + String(day).padStart(2, '0')
    names.forEach((service, i) => {
      if (day === 16 && i === 4) return
      const base = (i + 1) * 24000
      const weekend = [0, 6].includes(new Date(date).getUTCDay())
      const requests = Math.round(
        base * (weekend ? 0.65 : 1) * (1 + 0.08 * Math.sin(day * 3 + i)),
      )
      const rate =
        0.001 +
        i * 0.0005 +
        0.0008 * Math.cos(day + i) +
        (i === 5 ? Math.max(0, day - 21) * 0.004 : 0)
      const row = {
        date,
        service,
        region: 'demo-west',
        requests,
        errors: Math.round(requests * rate),
        p95_ms:
          day === 12 && i === 3 ? null : Math.round(50 + i * 24 + rate * 10000),
        cost_usd: day === 4 && i === 1 ? -5 : Math.round(requests * 0.06) / 100,
      }
      if (day === 21 && service === 'inventory') row.event = 'Warehouse sync deployed'
      if (day === 26 && service === 'inventory') row.event = 'Retry limit adjusted'
      rows.push(row)
      if (day === 11 && i === 2) rows.push({ ...row })
      if (day === 16 && i === 0)
        rows.push({ ...row, service: 'Catalog', requests: 9000 })
    })
  }
  return rows
}

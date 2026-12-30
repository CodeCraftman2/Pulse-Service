// `expected` is how many records the rows should contain. Fewer means partial data.
export function totals(rows, expected = rows.length) {
  const sum = (fn) => rows.reduce((total, row) => total + fn(row), 0)
  const requests = sum((r) => r.requests)
  const errors = sum((r) => r.errors)
  const costs = rows.filter((r) => r.cost_usd != null)
  const delays = rows.map((r) => r.p95_ms).filter((x) => x != null)
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    rate: requests ? (100 * errors) / requests : null,
    cost: costs.length ? sum((r) => Math.round(r.cost_usd * 100)) / 100 : null,
    peak: delays.length ? Math.max(...delays) : null,
    knownCosts: costs.length,
    partial: rows.length < expected,
    missingCost: costs.length < expected,
    missingLatency: delays.length < expected,
  }
}

// Compare adjacent windows ending on the selected end date.
export function watchlist(rows, dates) {
  const size = Math.min(7, Math.floor(dates.length / 2))
  if (!size) return []
  const changes = []
  for (const name of new Set(rows.map((r) => r.service))) {
    const service = rows.filter((r) => r.service === name)
    const rate = (days) => {
      const window = service.filter((r) => days.includes(r.date))
      if (new Set(window.map((r) => r.date)).size === size)
        return totals(window).rate
    }
    const before = rate(dates.slice(-2 * size, -size))
    const after = rate(dates.slice(-size))
    if (before != null && after != null)
      changes.push({ name, size, before, after, delta: after - before })
  }
  return changes.sort((a, b) => b.delta - a.delta)
}

export function simulate(requests, errors, target) {
  const projected = Math.round(requests * target / 100)
  return { projected, avoided: errors - projected }
}

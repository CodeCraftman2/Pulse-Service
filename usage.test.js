import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './demo.js'
import { clean } from './clean.js'
import { totals, watchlist } from './public/metrics.js'

const { rows, services, dates, issues } = clean(demo().reverse())

test('duplicate and mixed-case conflict do not inflate traffic', () => {
  assert.equal(rows.length, 239)
  assert.equal(services.length, 8)
  assert.equal(issues.length, 5)
  const conflict = rows.filter(
    (r) => r.date === '2026-10-16' && r.service === 'catalog',
  )
  assert.equal(conflict.length, 1)
  assert.notEqual(conflict[0].requests, 9000)
})

test('cost and latency issues leave requests available', () => {
  const day = rows.find(
    (r) => r.date === '2026-10-04' && r.service === 'checkout',
  )
  assert.equal(totals([day]).cost, null)
  assert.ok(totals([day]).requests > 0)
  assert.equal(rows.filter((r) => r.p95_ms == null).length, 1)
})

test('error rate is traffic weighted and absent without requests', () => {
  assert.equal(
    totals([
      { requests: 10, errors: 5 },
      { requests: 990, errors: 5 },
    ]).rate,
    1,
  )
  assert.equal(totals([]).rate, null)
})

test('comparison detects degradation and skips incomplete windows', () => {
  assert.equal(watchlist(rows, dates)[0].name, 'inventory')
  assert.deepEqual(watchlist(rows, dates.slice(-1)), [])
  assert.deepEqual(
    watchlist(
      rows.filter((r) => r.service === 'inbox'),
      dates.slice(0, 20),
    ),
    [],
  )
})

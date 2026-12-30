import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from './demo.js'
import { clean } from './clean.js'
import { totals, watchlist, simulate } from './public/metrics.js'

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

test('daily imports preserve notes, expose calendar gaps and reject invalid counts', () => {
  const first = { ...rows[0], date: '2026-01-01', event: 'Release' }
  const last = { ...first, date: '2026-01-03', event: '' }
  const merged = clean([{ ...first, event: '', errors: 0 }, last], [first])
  assert.equal(merged.rows.length, 2)
  assert.equal(merged.rows[0].event, 'Release')
  assert.equal(merged.rows[0].errors, 0)
  assert.deepEqual(merged.dates, ['2026-01-01','2026-01-02','2026-01-03'])
  assert.ok(merged.issues.some(i => i.type === 'Missing day'))
  assert.deepEqual(watchlist(merged.rows, merged.dates), [])
  assert.throws(() => clean([{ ...first, errors: first.requests + 1 }]), /Row 1/)
  assert.throws(() => clean([{ ...first, date: '2026-02-30' }]), /Row 1/)
})

test('fixed-traffic projections round to whole errors and work in either direction', () => {
  assert.deepEqual(simulate(916560, 26150, 0.5), { projected: 4583, avoided: 21567 })
  assert.deepEqual(simulate(1000, 10, 3), { projected: 30, avoided: -20 })
})

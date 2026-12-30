# Pulse

A morning dashboard for reviewing service volume, reliability and cost. Built with Node.js, browser JavaScript and SVG.

## Run locally

With Node.js 20+ and npm, run `npm start` from the repository root and open [Pulse](http://127.0.0.1:3000). No install step or API key is required. Set `PORT` to change the port.

The public version generates 30 days of synthetic data across eight fictional services. To use the assignment data, put the original `service-usage.json` beside `server.js` and restart. Git ignores the input file. Only use trusted local data. The server listens on loopback.

The [live demo](https://pulse-service-overview.vercel.app) runs on Vercel with the synthetic data. There, Vercel serves `public/` as static files and `api/usage.js` answers `GET /api/usage`. `server.js` is only used locally, and both share `usage.js`.

![Dashboard showing the generated demo](overview.png)

## Morning review

In the demo, inventory's error rate climbs from 0.54% to 2.85% in the latest week. Choose **Inspect inventory** to check when it started. Switch the trend to requests to see whether volume changed at the same time.

- Service and inclusive date filters update the whole dashboard. Search narrows the sortable breakdown. Select a service name to focus the page.
- Requests show volume. Error rate divides total errors by total requests. Known cost sums nonnegative reported values in cents. Peak p95 is the highest reported daily p95, since daily percentiles cannot establish a range-wide percentile.
- The comparison ranks services by the increase in error rate in percentage points (pp). It compares the last seven selected days with the preceding seven, shortening both windows equally for shorter ranges. Incomplete windows are skipped. An increase of at least 0.50 pp triggers the alert.

## How it works

The Node server loads the snapshot once. `GET /api/usage` returns cleaned rows, dates, services, coverage and quality notes. Filtering and aggregation run in the browser for this small dataset. The expected input is a JSON array of daily records with `date` (YYYY-MM-DD), `service`, `region`, `requests`, `errors`, `p95_ms` and `cost_usd`. The view assumes one region per service and at least one report on each date within a single year.

`clean.js` handles the rough edges found during review. `demo.js` creates independent examples of the same cases.

| Issue | Decision |
| --- | --- |
| Duplicate | Count each date, normalized service and region once. |
| Case variant conflicts with an existing record | Prefer the canonical lowercase spelling. Flag the conflict without guessing which service it represents. |
| Missing service-day | Mark totals partial. Avoid filling missing values with zeros. |
| Negative cost | Omit that cost until a possible credit is confirmed. Keep traffic and latency. |
| Missing p95 | Preserve null and use only available measurements for the peak. |

Asterisks flag partial coverage. Hollow chart points indicate partial days. Missing values break the line. Data notes cover the full snapshot.

## Verification and next change

Run `npm test` for four regression tests covering cleaning, weighted rates and trend detection. I also checked filtering, metric switching, a missing-cost day, table search and the notes dialog in Chrome, and checked desktop and mobile widths.

Next I would agree on service-specific error budgets with the operations lead. The current uniform threshold can miss small regressions in critical services.

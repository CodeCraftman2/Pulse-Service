# Pulse

Review service reliability, traffic and cost from daily JSON reports. Requires Node.js 20+ and npm. No install step, account or API key.

## Run

Run **npm start** from this folder and open [Pulse](http://127.0.0.1:3000). Set PORT to use another port. Run **npm test** for six tests covering data quality, comparisons, daily imports and simulations.

![Pulse dashboard](overview.png)

## Morning heads-up

Open [Pulse online](https://pulse-service-three.vercel.app/) or run locally. Click **Morning heads-up** beside Service overview to see all flagged services, estimated excess errors, coverage, the latest five events and a next step for the selected dates and services. Use **Copy report** for a text summary.

## Daily workflow

1. Explore the synthetic demo or drag **example.json** into the blue upload area. Uploads stay in this browser tab. A new file replaces the current snapshot by default.
2. For incremental reports, select **Merge into current data** before uploading the next day. Matching service-days are replaced. A new event overrides an old note. An omitted event keeps the existing note. Merging is disabled for synthetic demo data.
3. Open **Data quality** to review coverage, duplicate rows, missing days, updates and excluded measurements. Invalid JSON, dates or counts leave the previous view intact.
4. Filter by service and date. Switch metrics or use the arrow keys on the chart. Purple markers show events. Expand **Events** to add or edit one note per service-day. Clear a note and save to remove it.
5. **Download cleaned JSON** before refreshing or leaving. This saves all cleaned rows and notes, including those outside the filters. Reopen this file next time before merging new data. For automatic local startup, put it beside server.js as service-usage.json and restart. Keep private data out of deployments.

## Input

Use a JSON array like [example.json](example.json). Each row needs a real YYYY-MM-DD date, service, region and integer counts with 0 ≤ errors ≤ requests. Use one region per service. Optional fields are p95_ms, cost_usd and event (up to 160 characters). Unrecognized fields are omitted from exports. Upload limits are 5 MB, 366 calendar days, 100 services and 10,000 service-days.

Service names are trimmed and lowercased. Within one file, the first canonical lowercase row wins a duplicate. Missing or negative costs and latencies become null. Missing reports create gaps, never zeros. Coverage assumes every service reports every day between the earliest and latest dates.

## Reading the results

- The morning report ranks changes in traffic-weighted error rate. It compares adjacent windows of up to seven days each, skipping incomplete windows and windows without traffic. An increase of 0.50 percentage points triggers a flag. Estimated extra errors compare current failures with what the previous rate would imply at current volume. Event timing alone does not establish a cause.
- The simulator applies the target error rate to all reported traffic in the selection, rounding projected errors to the nearest whole number. It leaves the original metrics unchanged.
- Known cost sums reported amounts rounded to cents. Peak p95 is the highest daily p95. Asterisks and hollow chart points indicate partial data.

The local server listens on loopback. On Vercel, api/usage.js serves the initial snapshot. Browser uploads and the server use the same cleaner in public/clean.js.

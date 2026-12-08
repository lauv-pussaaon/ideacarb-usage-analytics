# IdeaCarb usage analytics

Signed-in page views for tenant apps. Not the anlt snapshot warehouse and not the admin console.

## What is stored

A view is stored when the browser is signed in and `organization_id` matches a `clients` row. The stored instance code comes from that row. Login, forgot-password, invite, and reset-password are not usage.

Keep: organization id, instance code, user id, display name, tenant role, page, session id, and the Bangkok day. Do not store IP, user agent, screen, language, or referrer.

Unique users are `COUNT DISTINCT user_id` over the selected range. The sparkline is the last 7 days ending on the filter end date. Filters apply to every number, including the chart. The client picker groups clients by whether they have page views in the selected range, highest traffic first. The overview is a top bar, a filter card, three metric cards, and a daily area chart, with the client table still below the chart. Each client row has a ดูเพิ่มเติม button that opens that client. The client page shows three full-width snapshot cards before the user table: reports by year, tCO2e by scope 1–4 (all reports, or one report), and the business-unit tree. The report list is newest created first, five reports per page, and can be filtered by status. Above those cards it shows the report count, the emission count, and a ring for emissions that have quantity data divided by all emissions. The overview client table shows the same three numbers, with the data share as a percent, and the dashboard Excel client sheet includes them. The overview address bar keeps the date range, search text, account types, selected clients, sort, and page, and a signed-out visit returns there after login. An emission has data when its quantity is above zero or any monthly quantity is above zero. Those cards follow the latest sync, not the selected usage dates. The dashboard Excel file has two sheets for the selected range. Clients are highest page views first. The user sheet lists every page that user opened in that range, highest page views first.

Account types: annual_member, trial, demo, internal, employee, project.

## Deploy

Public host `https://analytics.ideacarb.com`. The signed-in shell is a top bar on a white page, and the root font size is 22px. Fleet checkout is `~/ideacarb/stacks/ideacarb-usage-analytics`. Next.js is PM2 `ideacarb-usage` on `127.0.0.1:8792`. FastAPI is PM2 `ideacarb-usage-api` on `127.0.0.1:8791`. Role and database are `ideacarb_usage`. Do not point this app at `ideacarb_analytics`.

`./deploy/deploy.sh new` and `update` deploy `origin/master`. `teardown` leaves the database unless `--drop-db` is passed. Do not start a PM2 daemon. `pm2 save` only when other fleet apps are already in the list. Signed-out redirects use `APP_URL`, so the browser stays on the public host instead of `localhost:8792`.

Staff login is `STAFF_USERNAME` / `STAFF_PASSWORD` in gitignored `deploy/deploy.env`. Local `.env.local` points `DATABASE_URL` at the fleet Postgres host. The Next app and API still run on this machine.

Historical signed-in page views are copied from Supabase `app_usage_tracking` with `scripts/import-supabase-usage.py`. That copy keeps user id, role, page, session, and the Bangkok day. It does not keep a display name, and it does not read the anlt snapshot database.

`scripts/sync-client-structure.sh` is the one-time collect and the daily job. It runs on the fleet host, reads each `ideacarb_<code>` database as `postgres`, and replaces that client's reports, scope totals, and business units in `ideacarb_usage`. It does not copy user ids or emission line detail. `./deploy/deploy.sh new` and `update` install a crontab for 22:00 Asia/Bangkok. `teardown` removes that crontab.

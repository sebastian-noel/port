# Owner analytics

The dashboard is at `/admin` (the former `/admin/analytics` redirects here) with Overview and Details tabs. It requires a verified GitHub OAuth identity matching the configured stable numerical owner ID. It is excluded from public navigation and indexing, uses private/no-store responses, and checks the owner before reading aggregates. The database's private schema and RPC grants deny both anonymous and ordinary authenticated roles.

## Collection and privacy

The site counts public route views, PDF button clicks, GitHub and LinkedIn button clicks by page/placement, case-study card clicks, typing attempts, distinct participating loaded documents, and typing completions. Device means mobile-sized (up to 767 CSS px) or desktop-sized layout, not physical hardware. Repeat visits/reloads may count the same person again; there is no persistent visitor identifier or reliable exact unique visitor count. Typing engagement is not the authoritative ranked game record.

Only enumerated events, known page paths and content/button keys are accepted. No analytics IP address, full user agent, URL query/hash, location, referrer, game input, initials, or cross-site identifier is stored. Data is reduced immediately to daily Eastern-time aggregates; random event UUID receipts without event metadata deduplicate retries for at most two calendar days. No tracking cookie or browser storage identifier is used. The optional privacy preference cookie stores only an opt-out boolean; GPC and DNT override it. No analytics ads, recordings, or third-party scripts. The browser batches events and sends a best-effort beacon or keepalive POST; blocked analytics is silent and never delays clicks. The database accepts a maximum of 12,000 events/day; excess is discarded to protect free quotas. Counts are directional and can be affected by bots and delivery loss.

Use a daily pruning job and verify receipts and aggregates expire (13 months for aggregates). The collector additionally prunes on the first event each day. Run the following against the isolated rehearsal database first, after migration:

```sql
create extension if not exists pg_cron;
select cron.schedule('port-analytics-prune', '0 9 * * *', $$select public.port_analytics_prune();$$);
```

Browser storage/access laws vary. No collection is enabled by default. The browser makes one nonblocking eligibility request per loaded document before generating analytics events. The server rejects unapproved or unknown countries using Vercel's country header; the code is not retained. This is a conservative geographic gate, not a determination of each visitor's legal jurisdiction. Before turning it on, verify the applicable jurisdiction rules, privacy notice, and opt-out behavior, including hosting and processor practices. Where consent is required, keep collection disabled instead of enabling a banner-free collector. This is not a legal-compliance guarantee.

## Rehearsal setup (no production writes)

1. Apply the owner analytics migration to the separate rehearsal Supabase project and run the database tests. Do not apply it to production without owner approval.
2. Create a separate GitHub OAuth application with callback `https://<rehearsal-host>/api/analytics/auth/callback`. Grant only default public identity access; no repo or email scopes are requested. Use the exact HTTPS origin, not a wildcard. GitHub state and PKCE protect the exchange; the verified numerical ID is required before an eight-hour signed, Secure, HttpOnly owner cookie is issued.
3. Set the following environment variables in the rehearsal project (never commit values):
   - `PORT_ANALYTICS_ORIGIN`: exact HTTPS origin, no trailing slash.
   - `PORT_OWNER_GITHUB_CLIENT_ID` and `PORT_OWNER_GITHUB_CLIENT_SECRET`: OAuth application values.
   - `PORT_OWNER_GITHUB_ID`: verified numerical GitHub account ID.
   - `PORT_OWNER_SESSION_SECRET`: random secret of at least 48 characters, generated securely and unique to this environment.
   - `ANALYTICS_SUPABASE_URL` and `ANALYTICS_SUPABASE_SERVICE_KEY`: isolated Supabase server credentials. On the exact rehearsal origin only, leaving both unset uses the existing rehearsal Supabase server credentials. Analytics uses separate tables and does not read typing sessions.
4. Confirm owner sign-in, non-owner denial, logout, no-store headers, egress, scheduled pruning, and reports with synthetic data. Test public navigation with the collector blocked. Keep the sample traffic out of production.
5. Once approved, set `PORT_ANALYTICS_ALLOWED_COUNTRIES` to the comma-separated ISO country codes reviewed for banner-free collection (proposed initial scope: `US`; leave unset until reviewed). Explicitly enable both `PORT_ANALYTICS_ENABLED=true` (server kill switch) and `NEXT_PUBLIC_PORT_ANALYTICS_ENABLED=true` (build-time browser switch), then redeploy. Leaving either unset prevents collection. A server kill-switch deployment stops writes even from an older client. Separately configure production with its own OAuth app, database, and signing secret only after release/migration approval.

To revoke existing owner sessions, rotate the session secret. Change the owner allowlist only with deliberate, verified account ownership. Use the owner dashboard only on the configured origin.

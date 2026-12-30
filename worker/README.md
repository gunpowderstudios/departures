# Tim's Timetable Worker — v16.0.3 release notes

The website is deployed by GitHub Pages. **Updating this file on GitHub does not deploy the Cloudflare Worker.** Until the Worker is separately deployed, the new browser request engine is compatible with the old proxy.

## Deploy / rollback checklist

1. In Cloudflare, save the current Worker version and confirm the existing secrets and settings. Never copy secret values into GitHub.
2. Keep `TFL_KEY` and `BODS_KEY` (or `BOD_KEY`) intact. Leave `ENABLE_NEXTBUSES` disabled unless provider usage has been approved. No new provider keys are required for this release.
3. Configure a **required** Rate Limiting binding named `TT_RATE_LIMITER` on the Worker. Pick a limit based on traffic and upstream allowances; for initial testing, 120 requests per minute per IP/provider is a cautious starting point, not a guaranteed upstream quota. Cloudflare's limiter is not a global provider quota. Use provider budgets and edge monitoring as well. Without this binding, the new Worker returns 503 for routes using private keys rather than exposing provider quota. Configure it before deploying. Set alerts for provider usage. CORS does not authenticate callers; non-browser clients without Origin are intentionally supported.
4. Deploy the reviewed version of `tt-proxy.js` to the existing Worker. Check the root health response, public boards, searches, TfL route sequence, both journey endpoints, the BODS endpoint (if enabled), and the location lookup. Check `429` and `Retry-After` behaviour with mocked tests; do not intentionally flood providers.
5. Roll back using Cloudflare's previous Worker version if a provider begins failing. Roll back the GitHub release separately if necessary.

## Behaviour

- Only the app's known provider paths are accepted; query parameters are canonicalised and client-provided credentials removed. New provider endpoints must be deliberately added.
- Live forecasts are cached briefly at the edge, not by the browser HTTP cache. Nearby TfL stop searches are cached for 300 seconds; route metadata for 600 seconds. Failed HTTP responses are not cached as successful data.
- The browser's shared data engine coalesces in-flight requests and observes provider cooldowns after rate limiting. It will not bypass explicit `429` or `503 Retry-After` responses. An explicit Retry-After is respected (minimum five seconds); an unspecified rate limit pauses a provider for two minutes. A provider-wide pause is intentionally conservative because upstream limits may be shared. An ordinary server or connection failure allows at most one direct attempt (14+10-second browser timeouts for ordinary requests). The Worker exposes its response timestamp for clock-independent rail feed freshness; older proxies fall back to the device clock if no server timing is available. The app's existing device-local offline snapshots are distinct from the fresh cache.
- Cross-country GETs and Entur POSTs share the browser request policy; international providers still connect directly where no proxy route exists.
- This is a preparation for provider adapters, not a new Darwin or international GTFS-Realtime integration. Those integrations require separate provider access, licensing and testing. Do not imply nationwide live bus predictions from vehicle-position data.
- Run `node tests/worker.cjs` and `node tests/reliability.cjs` before deployment.

The public site should not claim a Worker release is deployed until the live endpoint is confirmed.

**Credential safety:** deploy the upstream-error redaction fix before rotating the TfL key. Upstream response bodies may contain credential-bearing URLs; the proxy now returns generic errors and redacts the private key from successful TfL payloads. Revoke the previous TfL key and update the Worker secret, then check arrivals and timetables. Do not commit credentials.

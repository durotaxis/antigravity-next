# New Screen Specification

Last updated: 2026-10-31

## 1. Scope

This document describes the current behavior of the Next.js new screen.

The scope of this document is:

- `client/app/page.tsx`
- `client/app/components/RunUploader.tsx`
- `client/app/components/CorosDirectReceive.tsx`
- related shared APIs used by the new screen

It does not define the legacy screen except where the new screen opens or embeds legacy functionality.

## 2. Screen Purpose

The new screen is the main user-facing screen for:

- normal run image upload
- result viewing
- run card browsing
- image viewing
- opening legacy chart/detail overlays

It is the normal screen.
The legacy screen is the debug / operational companion.

## 3. Main Screen Structure

The new screen contains these major areas:

- Page header
- `RunUploader`
- `COROSから受信`
- error banner
- efficiency chart
- run card grid
- image lightbox
- legacy chart modal
- legacy minute-detail modal

## 4. Run List Loading

### 4.1 Data source

On load, the new screen fetches:

- `GET /api/runs?includeDerived=1`

### 4.2 What the screen builds from the API

The screen normalizes API rows into run cards with:

- date
- distance
- total time
- steps
- stride
- heart rate
- cadence
- speed
- message
- images

The run-list API returns the current date-level `daily_summary.message` as the card message. This includes the selected legacy run comment saved by APPLY. A newer `run_messages.created_at` does not replace that selection in the response. Empty daily messages remain empty. Reloading the new screen reads the saved selection.

### 4.3 Filtering behavior

The screen hides today's placeholder-like card when it contains no meaningful run data.

This is intended to avoid showing an empty day card before real data exists.

## 5. RunUploader

### 5.1 Purpose

`RunUploader` is the main upload entry point on the new screen.

### 5.2 Inputs

The component uses:

- `Run Date (Upload Target)`
- one file

The file can currently be either:

- one image file
- one `TCX` file

### 5.3 Upload API

The component currently switches API route by file type.

- image file
  - `POST /api/analyze`
- `TCX` file
  - `POST /api/import-tcx`

Image upload sends:

- `image`
- `date`
- `ocr_mode=python`

TCX upload sends:

- `file`
- optional `date` fallback

### 5.4 Upload date meaning

For image upload:

- the selected `Run Date (Upload Target)` is sent as the upload target date
- this date is used as fallback when OCR does not provide a date

For `TCX` upload:

- the run date is resolved primarily from the `TCX` filename
- if filename resolution fails, the server may fall back to `TCX` contents
- the UI date is only a fallback and is not the primary source of truth for `TCX`

### 5.5 OCR mode

The new screen is currently defined to use:

- Python OCR

This applies to image upload only.

`TCX` upload does not use OCR.

### 5.6 Result handling

After successful upload, the component refreshes the page.

It also handles:

- duplicate upload reuse
- OCR failure response
- missing run date response

More specifically:

- duplicate upload
  - reuses the existing imported asset/data and reloads the page
- OCR failure
  - keeps the imported image but reports that analysis values could not be extracted
  - does not immediately reload the page in that branch
- missing run date
  - asks the user to set or confirm the upload target date and retry

For `TCX` upload:

- successful import
  - saves run-based TCX minute cache
  - updates `daily_summary`
  - reloads the page

## 6. New Screen Ingest Behavior

The new screen currently supports three ingest paths:

- single-image ingest path
- `TCX` ingest path
- manual COROS MCP receive path

The image path performs:

- image upload
- asset creation or reuse
- OCR
- run-date resolution
- run-image link creation
- image metric persistence
- `daily_summary` creation or update
- advice generation/update in the server flow

The image path therefore combines:

- one uploaded image
- OCR result
- cache/Fit-derived supplemental metrics
- same-date summary merge behavior
- possible advice/message persistence

The `TCX` path performs:

- `TCX` upload
- run-date resolution from filename/content
- run-based minute-cache creation
- `daily_summary` regeneration/update from `TCX`

COROS FIT is not uploaded through `RunUploader`. It is supplied by the separate COROS synchronization flow and processed by the local server. Its date-level metrics and generated Run Comment are written into the shared `daily_summary` and `run_messages` data used by the new screen. A COROS FIT run can therefore appear in the new-screen run cards without adding FIT selection to `RunUploader`.

While automatic reflection is ON, the local server checks the COROS FIT and metadata directories at startup and every 30 seconds. New or changed FIT data is converted into minute data, date-level summary data, Run Comment input, and route-video data. Reprocessing the same `labelId` overwrites its generated artifacts.

The new screen includes a `FIT自動反映` ON/OFF switch for this local automatic processing.

- `GET /api/coros-auto-import` returns the saved enabled state, running state, 30-second interval, and latest processing error
- `PUT /api/coros-auto-import` accepts a boolean `enabled` and persists it in `data/coros/auto-import-settings.json`
- the setting is shared by clients and survives server restarts; the initial setting is ON when no settings file exists
- OFF disables subsequent automatic FIT import and the Run Comment inbox scan in the same processing pass, including at server startup
- an already-running pass finishes without aborting its saves or comment generation
- turning ON starts a check immediately and then every 30 seconds; an existing in-flight pass is reused without overlap
- the screen distinguishes OFF from OFF with a pass still finishing and reports setting-save or processing errors
- the browser refreshes this control's status every 10 seconds, including while automatic reflection is OFF
- the separate five-minute COROS acquisition schedule continues independently
- manual import/apply operations and FIT-to-summary calculations are unchanged
- malformed settings are reported as an error and do not silently enable processing

The `取込完了の携帯通知` control enables browser system notifications on the current device while the screen remains open.

- the user explicitly enables notifications with a button; HTTPS, browser notification permission, and Service Worker support are required
- notifications use `ServiceWorkerRegistration.showNotification()` for Android compatibility; no Push API subscription or background polling is added
- while notifications are enabled, the control provides a test-notification action plus visible browser-permission, Service Worker, server-sequence, and device-cursor diagnostics
- a test notification does not advance or otherwise change the imported-RUN completion cursor
- completion means that the imported RUN metrics and generated comment have been saved successfully, not merely that the FIT was downloaded
- the automatic scan returns each successfully applied RUN with its source revision; route-only repair, unchanged data, empty scans, failed RUNs, and temporary service-unavailable comments do not generate completion events
- successful RUNs in a partially failed pass still produce their own completion events; failed RUNs remain errors
- the server atomically persists completion revisions and the latest 100 events in `data/coros/import-completions.json`, retaining duplicate suppression across restarts
- the existing `GET /api/coros-auto-import` response additionally returns `completionSequence` and `completions`; the existing 10-second screen status check detects them
- notification preferences and the last displayed event sequence are saved per browser and API base; enabling starts from the current sequence without announcing old imports
- the notification cursor advances after successful display; a failed display retries on a subsequent status check, and Web Locks coordinate open tabs where supported
- receiving a new completion also refreshes the RUN list without reloading the page; tapping a notification focuses the app or opens it
- COROS acquisition and local FIT scan intervals are unchanged; mobile background suspension can delay detection until the page runs again

The manual receive section includes a collapsed `デバッグ` area with `指定日のランを強制再取り込み`.

- it targets every running activity returned for the selected date and sends boolean `force: true` to POST `/api/coros-mcp/receive`
- ordinary reception defaults to `force: false` and continues to reuse valid FIT pairs and skip already applied runs
- force downloads FIT and activity details again even if already present and unchanged, then runs the existing minute/route generation, exact date-summary recalculation and comment overwrite for the same activity IDs
- the UI explains that this overwrites outputs and consumes COROS download allowance and comment-generation API calls; it is disabled while busy, disconnected or missing a date
- a replacement FIT is validated before replacing the old file; a failed download or FIT validation preserves the existing FIT and metadata, reports that run as failed and continues other runs
- existing shared import locking, per-pass download cap, per-run failure handling and manual-reception push notifications apply to forced reception too

The manual `指定日のランを受信` flow has a separate `手動受信の携帯通知` opt-in for Web Push.

- the target file format is COROS `.FIT` (the older TODO's `.JIT` spelling referred to this format)
- enabling requires HTTPS, notification permission, Service Worker and Push API support; on iPhone/iPad use the app installed on the home screen
- the server generates VAPID keys once and atomically persists keys and subscriptions in ignored `data/coros/push/state.json`; the private key and subscription keys are never returned by the API
- `GET /api/coros-push` exposes the application public key; JSON POST `/subscribe`, `/unsubscribe` and `/test` register the current device, disable its registration and send an actual server-originated test push
- mutation requests require the app Origin hostname; subscription endpoints must belong to supported Google, Mozilla, Apple or Windows push services
- the initiating browser includes its saved notification ID in POST `/api/coros-mcp/receive`; the server validates that ID before starting reception and continues processing after the page disconnects
- after the existing FIT metrics/comment/route processing finishes, the server sends one result push to that device, including the date and imported/skipped/failed counts; partial failures and empty dates also receive a result, and a failed reception receives a failure notification
- the Service Worker's push event displays the notification even when no app window is open; tapping it opens or focuses the app
- manual receipt notifications are independent of the automatic-import foreground cursor and do not create duplicate automatic-import completion events
- failed push delivery does not undo a successful import; its error is returned in the receipt, and 404/410 registrations are removed so the user can enable notifications again
- the server must remain running and reach the browser's push service; `WEB_PUSH_SUBJECT` optionally sets the VAPID contact URI, and inherited `HTTPS_PROXY` is used for outbound push when configured
- notification delivery depends on the device/browser push settings and network; browser force-stop and OS restrictions can delay delivery

- for mobile HTTPS use, both the page and its API must be reachable securely
- HTTP on `PORT` (default `3000`) continues to serve the legacy screen and API
- HTTPS on `HTTPS_PORT` (default `3443`) is the secure new-screen entry point when either `HTTPS_PFX_PATH`, or both `HTTPS_KEY_PATH` and `HTTPS_CERT_PATH`, are configured
- on the HTTPS listener, `/api/*` and `/assets/store/*` continue to be handled by the local API application; other paths, including `/`, Next.js assets, and the notification Service Worker, are forwarded to the new-screen server at `CLIENT_URL` (default `http://localhost:3001`)
- when `CLIENT_URL` uses a loopback hostname but the Next.js server is bound to a local network address, the HTTPS entry point may connect through that matching local interface address
- opening `https://<page-host>:3443/` therefore displays the new screen; the legacy screen remains available through HTTP on port `3000`
- `HTTPS_PASSPHRASE` supplies the optional private-key or PFX passphrase
- `NEXT_PUBLIC_API_URL` remains the authoritative explicit API URL; when it is absent, an HTTPS page uses its own origin (normally `https://<page-host>:3443`) and an HTTP page uses `http://<page-host>:3000`
- the certificate must be trusted by the phone or browser and must contain the hostname or IP address used to open the app

COROS metadata JSON is read as UTF-8. Both UTF-8 with BOM and UTF-8 without BOM are accepted; a leading BOM does not cause FIT ingest to fail. This input compatibility does not change FIT parsing, TCX behavior, or `daily_summary` calculation rules.

The new screen displays COROS synchronization status sourced from the Codex automation `memory.md`.

- the status panel shows the latest automation processing time
- it shows the latest successful FIT download time from COROS metadata
- it shows the next expected execution time based on the configured 10-minute interval
- the panel refreshes once per minute
- when the automation memory has not been updated for more than 20 minutes, the panel displays a stopped-or-delayed warning
- the automation memory text remains expandable in the panel for operational diagnosis

Windows also runs an external synchronization watchdog through Task Scheduler.

- the watchdog runs independently of the Codex desktop process every 10 minutes
- it reads `data/run-comment/state/coros-sync-state.json`
- when `updatedAt` is more than 20 minutes old or cannot be read, it notifies the logged-in Windows user that COROS synchronization has stopped and the Windows Codex app must be restarted
- it does not restart Codex automatically
- it records its notification state in `data/run-comment/state/coros-sync-watchdog.json`
- after one stopped-state notification, further notifications are suppressed until synchronization recovers
- after recovery, a later stopped state produces a new notification

The Codex COROS automation uses minimal differential synchronization.

- it does not re-read a fixed seven-day window and revalidate every historical FIT on each 10-minute run
- the activity query boundary is the `startTimestamp` of `lastImportedActivity`
- the automation queries RUN activities whose `startTimestamp` is greater than or equal to that boundary
- the boundary is inclusive so that the last imported activity is rechecked by `labelId` and any same-timestamp activity or partially persisted retry remains discoverable
- when the COROS API accepts only date-based query bounds, the automation queries from the Japanese calendar date containing the boundary and filters the returned activities locally by `startTimestamp >= lastImportedActivity.startTimestamp`
- when no imported activity exists yet, the automation queries the current Japanese calendar date as its initial range
- no new COROS activity is a normal successful result
- local FIT and metadata file existence is the primary completion check
- when both files exist, the automation skips activity-detail retrieval, FIT download, signature validation, and SHA recalculation
- when only FIT exists, metadata is reconstructed from the existing FIT plus COROS activity detail
- when metadata or both files are missing, the automation gets that activity's FIT download URL through `queryActivityFitFileDownloadUrls` and downloads only that activity
- `downloadActivityFitFiles` is not used because its binary response is not accepted by the current Codex client; the download-URL route is the primary FIT retrieval path
- an activity returned by the COROS activity list is processed without a separate "FIT not available yet" pending state
- the activity cursor advances only after both FIT and metadata exist
- an MCP call, download-URL retrieval, FIT download, signature-validation, or local-persistence failure is recorded as an error and prevents the cursor from advancing past that activity; the activity is retried on the next scheduled run
- `lastSuccessfulListCheckAt` may be updated for status reporting, but it is never used as the activity query boundary
- an empty activity-list result does not advance `lastImportedActivity`; the next scheduled run queries again from the same inclusive imported-activity boundary
- `memory.md` is overwritten with the latest compact status instead of accumulating repetitive successful-run history

Current `TCX` handling note:

- `COROS` `TCX` is treated as run-based data
- `daily_summary` remains date-based
- when `TCX` exists, the server updates `daily_summary` from `TCX`-derived values
- TCX Run Comment generation receives only complete-rest time windows as additional second-level context
- complete rest is recorded speed of at most `1.0 m/s` and cadence of `0` for at least `10 seconds`
- each supplied window contains its start time, end time, duration, heart rate at the first valid sample, heart rate at the last valid sample, and their difference; near-LT and moving-recovery classifications are not supplied
- prompt context notes that a single run may contain stops caused by traffic signals or similar circumstances
- when the run structure is clearly interval training, the comment may use Daniels, Canova, and Norwegian training principles as reference frameworks
- the comment must not assert a named method when the run data does not establish it
- the comment appends next-training advice suited to the current run data, using the running theories of Daniels, Bakken, Canova, Lydiard, and Peter Coe as references
- the generated comment does not use technical terminology or theory names and explains the advice in language understandable to the general public
- the most recent saved RUN COMMENT before the current run is attached as comparison context, ordered by run date and `run_id`
- evaluations, observations, and workout suggestions that are substantively the same as the previous RUN COMMENT are omitted; changing only numeric wording does not make a point new
- complete-rest windows remain on the chart timeline and are not removed or compressed
- this analysis does not rewrite TCX points, minute adjustment, splits, or `daily_summary` metrics

### 6.1 TCX route-video data

The TCX ingest path also extracts GPS route points for the run-video feature.

- route data is stored separately as `storage/cache/tcx_route_YYYY-MM-DD_HHMMSS.json`
- route points retain timestamp, latitude, longitude, distance, speed, heart rate, pitch, and altitude when available
- this cache is independent of the minute and split caches
- creating or reading it does not change TCX minute adjustment, split, or `daily_summary` behavior
- for an older run whose source TCX still exists, the route cache may be created lazily when the video route is first requested

### 6.2 COROS FIT route-video data

The COROS FIT ingest path also creates route data for the existing RUN VIDEO feature.

- route points are extracted from second-level FIT `record` messages rather than the one-minute aggregates
- FIT semicircle coordinates are converted to latitude/longitude degrees before persistence
- route data is stored as `data/coros/route/YYYY-MM-DD_<labelId>.json`
- `labelId` is exposed as the RUN VIDEO `runId`
- each route point can retain timestamp, elapsed time, latitude, longitude, distance, speed, heart rate, pitch, and altitude when present
- reprocessing the same `labelId` atomically overwrites its COROS route JSON
- the existing `GET /api/tcx-route/:date` response includes both TCX and COROS FIT routes; the endpoint name remains unchanged for client compatibility
- when both sources contain routes for the selected date, the existing RUN VIDEO run selector can switch between returned runs
- adding a COROS route does not change TCX route-cache creation or TCX route values

### 6.3 Manual COROS MCP receive

The new screen includes a `COROSから受信` panel for manually receiving all RUN activities for one selected Japanese calendar date.

- `GET /api/coros-mcp` returns the local connection and running state
- `POST /api/coros-mcp/connect` starts the independent COROS OAuth flow and returns its authorization URL
- `GET /api/coros-mcp/callback` completes that OAuth flow
- `POST /api/coros-mcp/disconnect` removes the locally stored connection credentials
- `POST /api/coros-mcp/receive` receives the selected date and returns per-activity imported, skipped, and failed results
- the UI provides connect/reconnect, status refresh, disconnect, date selection, and receive controls
- after a receive operation, the new-screen run list is refreshed

This OAuth client is local to Run Comment. It does not reuse ChatGPT/Codex credentials, use the COROS Partner API, advance the Codex acquisition cursor, or add or replace a background acquisition schedule.

The server discovers the COROS MCP authorization metadata, uses dynamic client registration and PKCE S256, and stores credentials separately under `data/coros/oauth`. Only documented regional COROS MCP resource URLs are accepted. The callback must use `/api/coros-mcp/callback` over loopback HTTP or HTTPS.

For each returned RUN activity, the server retrieves its details and FIT download URL, validates the FIT before replacement, and writes the FIT and metadata into the existing COROS directories. The existing COROS importer then owns minute data, exact date-level metrics, Run Comment generation, and route output. The manual receiver shares the existing import lock with automatic processing and reuses already-valid local FIT pairs when possible.

The manual path does not alter `RunUploader`, TCX behavior, same-date aggregation rules, FIT calculations, or the existing automatic reflection and scheduled acquisition behavior. It fails explicitly for unknown required live-tool arguments, unrecognized or truncated activity responses, unsafe IDs, date mismatches, and invalid FIT downloads rather than inventing fallback values.

The manual receiver also accepts the verified `querySportRecords` text report beginning with `Sport Records — YYYY-MM-DD to YYYY-MM-DD (N records)`, whether returned as plain text or a JSON-encoded string. It extracts each numbered activity's full string `LabelId`, `SportType`, and `Time Window` timestamps. The reported count must match the parsed activities, required fields must be present, and report dates must match the requested date. An explicit zero-count report with no activity body or the verified `No sport records found from YYYY-MM-DD to YYYY-MM-DD.` response is accepted as an empty text list only for the requested date; unknown or incomplete text remains an error. Existing structured JSON activity lists remain supported.

For `getActivityDetail`, the verified text report headed `🏃 Outdoor Run Activity Details` with workout time and distance is preserved in metadata as `{ format: "coros_mcp_text", text: ... }`; it is not converted into summary metrics. `Workout Time` accepts both minutes:seconds (for example, `39:49`) and hours:minutes:seconds (for example, `1:13:32`). Other unrecognized text detail formats fail explicitly. `queryActivityFitFileDownloadUrls` also accepts the verified `Activity FIT file download URL(s):` text report with exactly one numbered FIT filename entry and its URL from a single-activity request. FIT filenames may contain ASCII letters, digits, underscores, and hyphens before `.fit`; COROS storage filenames (for example, `481401602706538607_b20dd4e4f2.fit`) need not match the requested activity ID. The request determines the activity association; multiple entries and malformed reports are rejected. Explicit activity IDs in structured JSON responses must still match the requested activity. The existing official COROS HTTPS URL and FIT integrity checks still apply. Plain-text and JSON-encoded reports are both supported, along with existing structured JSON responses. FIT parsing and `daily_summary` calculation rules are unchanged.

## 7. Run Cards

Each run card displays:

- date
- run ID
- distance
- total time
- coach advice message if present
- stride max/avg
- heart rate max/avg
- speed max/avg
- pitch max/avg
- image thumbnails

Implementation note:

- the underlying legacy chart/detail state still exists
- but `Chart` / `Detail` shortcuts are currently hidden from the visible run-card UI

## 8. Card Image Area

The card image section shows linked run images.

Images are displayed through the shared image grid/lightbox behavior.

Clicking an image opens the lightbox.

## 8.1 Run Video

Each run card provides a `RUN VIDEO` action.

- the action requests run-owned GPS data for the card date
- when multiple TCX runs exist on the date, the modal allows the user to select a run
- the route is rendered on OpenStreetMap tiles with attribution
- the replay shows the completed route, current position, elapsed time, distance, speed, heart rate, and pitch
- metric text is drawn directly over the map with a dark outline and no opaque background panel so that the route remains visible
- playback is compressed to approximately 45 seconds
- the user can preview the replay or save it as a WebM video in supported browsers
- a missing GPS route is reported without changing the run or its stored summary
- invalid or temporarily unavailable GPS points are skipped, and drawing falls back to a valid route point instead of interrupting playback
- MP4 generation is outside the current implementation because the local environment does not currently provide FFmpeg

## 9. Legacy Chart and Detail Access

The new screen can open legacy functionality in overlays.

Current UI note:

- the underlying legacy overlay logic still exists
- however, the `Chart` and `Detail` buttons are currently hidden from the new-screen run cards
- so this access path is not currently available from the visible new-screen UI

### 9.1 Chart button

The `Chart` button opens:

- `LegacyStrideChart`

for the selected run date.

### 9.2 Detail button

The `Detail` button opens:

- `LegacyMinuteDetail`

for the selected run date.

### 9.3 Meaning

The new screen remains the primary screen, but it can reuse legacy chart/detail views without moving the user into the full legacy operational UI.

## 10. Lightbox

The new screen includes a lightbox for run images.

The lightbox is display-only in the new screen flow.

## 11. Error Handling

The new screen can surface these categories of errors:

- run list fetch failure
- upload failure
- OCR failure
- missing run date

These are shown through:

- error banner
- alert dialogs

## 12. Data Role of the New Screen

The new screen is responsible for the ordinary user flow:

- upload one run screenshot
- persist image data
- update day summary
- view saved runs

The new screen is not intended to be the bulk sync/debug screen.

## 12.1 COROS Run Comment Inbox

The new screen can display a Run Comment imported independently of TCX.

- Codex Scheduled Task writes UTF-8 JSON to `data/run-comment/inbox`
- filenames use `run_<activityId>.json`
- required fields are `date` and `activityId`; any incoming `message` is ignored
- the local server generates the Run Comment from COROS activity data through `gemini_service`
- Gemini generation uses the Google GenAI SDK (`@google/genai`) through the shared `gemini_service.js` generation function for COROS, TCX, image advice, and trend-chart advice.
- Model selection tries `gemini-3.8-flash`, then `gemini-3.7-flash`, then `gemini-3.6-flash`, proceeding to the next model only if the preceding attempt throws an error. No other models are attempted. If all three fail, the existing caller-specific error handling and temporary-unavailable messages apply.
- Each model attempt has a 180-second deadline. An empty text response or timeout advances to the next configured model. Late responses are ignored. Error messages are not saved as generated guides.
- The processed JSON records the successful model. Prompts, image inputs, and summary/message persistence rules are unchanged by this SDK migration.
- The separate `gemini_vision_ocr_service.js` OCR path uses `@google/genai` with its existing OCR model, image and JSON prompt.
- the server writes the locally generated message into `run_messages` with `activityId` as `run_id`
- an existing `(date, run_id)` message is overwritten
- after generation, the same latest message is always written to `daily_summary.message`; it is not left `null` while waiting for a separate Apply action
- on the legacy analyzer, the `Apply` button is available for both TCX and COROS FIT; it copies the currently selected run's saved Run Comment into `daily_summary.message`
- COROS FIT still applies its newly generated comment automatically; the button permits manual reapplication of a selected run comment and is not a prerequisite for initial persistence
- automatic import regeneration of the same activity overwrites both `run_messages.message` and `daily_summary.message` with the newly generated message
- after a successful database write, the JSON is moved to `data/run-comment/processed`
- invalid or failed JSON remains in the inbox for correction or retry
- immediately after automatic import, the latest imported run message for a date and `daily_summary.message` represent the same latest generated Run Comment
- this flow does not read or modify TCX caches
- when the date has no `daily_summary`, the server creates the run card from available COROS summary fields
- when the date already has `daily_summary`, existing metric fields are left unchanged
- run-card creation occurs only while importing a new or updated JSON from `inbox`
- files already in `processed` never recreate a deleted run card

## 13. Relation to Legacy Screen

The legacy run pager provides `共有用HTML` for an offline report of the selected run. See `LEGACY_SCREEN_SPEC.md` section 14.1 for content and source rules.

The conceptual separation is:

- New screen
  - normal upload and viewing
- Legacy screen
  - analyzer/debug/manual sync operations

This is the current operational split between the two UIs.


## Selected-run Gemini and notification restoration (2026-11-03)

The new screen continues to display persisted DB comments. After comment persistence, notification preparation extracts the 1分毎テーブル所見 section from the saved run comment. Notification text is now generated as specified below, instead of displaying those findings directly.
The legacy shareable HTML includes visible minute tables with displayed values and correction annotations.

## HTML export

- `HTML保存` saves the rendered trend chart and the first six run cards in screen order in one standalone HTML file, preserving the screen colors and layout. If fewer than six cards exist, all available cards are exported.
- Max and Avg export charts use the same first six cards (or all available cards if fewer), plotted chronologically. The live chart date filter affects only the screen. The filter controls, live chart analysis, later cards and their images are excluded from export.
- Card metrics and comments remain HTML text. Charts and images are embedded for offline viewing, with an embedded offline tooltip script. Max and Avg tooltips show the exported runs' values using the on-screen units on hover or tap.
- Upload, synchronization controls, and export controls are omitted. Image retrieval or export errors are reported to the user.
- Saving does not generate advice or update stored run data.

- New-screen HTML saving is enabled after run data has loaded. Export checks that cards exist and that both trend charts contain data and rendered points before saving, preventing an empty frame-only file.

## HTML readiness and confirmed comments (2026-11-28)

- Legacy explicit comment regeneration creates a preview only. 「採用」 saves the selected RUN comment only. The new screen continues to show the previous daily message until Apply（新画面に反映） copies the saved RUN comment and the list is reloaded.
- HTML export verifies nonempty chart data, a laid-out chart, and explicit per-data-index export markers. It does not depend on the first Recharts internal dot group. The same markers supply offline tooltip positions and labels. Missing/unfinished charts still block export with a specific message.

## Gemini notification reaction (2026-11-28)

- After RUN comment persistence, send only its `1分毎テーブル所見` to Gemini for a short Japanese reaction as こめっこ from 『この素晴らしい世界に祝福を！』. Request one sentence, at most 60 characters, grounded in the findings. As approved on 2026-11-29, use only `gemini-2.5-flash-lite` for notifications, with existing structured safety-block handling and without the RUN COMMENT prefix. RUN analysis retains its existing model order.
- Append this reaction to the existing import-result notification body for both manual reception and automatic import. Manual reception combines successfully saved RUN findings into one reaction per receipt; automatic completion creates one reaction per new RUN revision after duplicate suppression.
- Persist the automatic reaction as `notificationReaction` in the completion journal. Polling, display retries, and restart reuse it without another Gemini request. Historical events without a reaction show only the import result.
- Missing findings, generation failure, safety refusal, empty or overlong output produce an import-result-only notification. They do not fail or undo RUN import. Existing receipt failure/test notifications keep their purpose.
- The reaction is notification text only; saved RUN comments, daily_summary messages, metrics, and Apply confirmation remain unchanged.

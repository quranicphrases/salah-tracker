# design.md

The single source of truth for what salah-tracker does and how it is built: product rules, data model, screens, backup sync, code architecture and repo map. Code must match this file. When code changes, update this file in the same change (see `AGENTS.md`).

## 1. Product

An attendance register for prayers: which prayers were prayed, missed, or made up, per day, for decades. One person, a browser, no server of ours.

- Static site (GitHub Pages). Plain HTML, CSS and ES modules. No build step, no npm packages.
- Mobile first, Chrome first. Tablet and desktop layouts are deferred (the page shows as a centred 480px column on wide screens).
- Data lives in the browser (IndexedDB). Optional backup goes to the user's own Google Drive, straight from the browser.

## 2. Prayers and boxes

17 boxes per day. The order is permanent: it is the character position in the stored string. **`js/slots.js` is the single place** that defines the boxes, their categories and how each category looks and behaves; everything else (views, rules, CSS variables) reads from it. To change a prayer's category, a label or a shade, edit `slots.js` only.

### Categories (the prayer scale)

| Category (`CATEGORIES` key) | Meaning | Shape | Outline | Shade strength | Can be owed / made up | Missed shown red |
|---|---|---|---|---|---|---|
| `farz` | Mandatory, must pray | square | solid, thick | 100% | yes | always |
| `witr` | Witr (Hanafi: necessary) | square | dashed, thick | 80% | no | always |
| `sunnah` | Strongly recommended (regular Sunnah of the Prophet ﷺ) | circle | solid | 58% | no | Settings checkbox (default on) |
| `nafl` | Optional, including the non-emphasised 4 sunnat of Asr and Isha | circle | dashed | 34% | no | Settings checkbox (default on) |

Shade strength is a gradient: the green (prayed) and red (missed) of a box are mixed with the card colour at this strength, so mandatory boxes are the boldest and optional ones the palest. Made up (amber) exists only for farz.

### Boxes

| Index | Constant (`k`) | Category | Rakat |
|---|---|---|---|
| 0 | `fajr_2_sunnat` | sunnah | 2 |
| 1 | `fajr_2_farz` | farz | 2 |
| 2 | `zohar_4_sunnat` | sunnah | 4 |
| 3 | `zohar_4_farz` (Jumu'ah on Fridays) | farz | 4 (2 for Jumu'ah) |
| 4 | `zohar_2_sunnat` | sunnah | 2 |
| 5 | `zohar_2_nafl` | nafl | 2 |
| 6 | `asr_4_sunnat` | nafl | 4 |
| 7 | `asr_4_farz` | farz | 4 |
| 8 | `maghrib_3_farz` | farz | 3 |
| 9 | `maghrib_2_sunnat` | sunnah | 2 |
| 10 | `maghrib_2_nafl` | nafl | 2 |
| 11 | `isha_4_sunnat` | nafl | 4 |
| 12 | `isha_4_farz` | farz | 4 |
| 13 | `isha_2_sunnat` | sunnah | 2 |
| 14 | `isha_2_nafl_1` | nafl | 2 |
| 15 | `isha_3_witr` | witr | 3 |
| 16 | `isha_2_nafl_2` | nafl | 2 |

The list is final for all schools. Adding or reordering boxes would need a format version bump and a migration. Each box's on-screen text (`label`: Farz, Sunnat, Nafl, Witr) is separate from its category, because for example the 4 sunnat of Asr are labelled Sunnat but belong to the optional category.

## 3. Data model

- One record per day. Key: browser-local date `YYYY-MM-DD`. Value: a 17-character string of digits, one per box, plus `u`, the last-edit time in epoch seconds.
- Values: `0` not marked, `1` prayed, `2` made up (farz boxes only), `3` Jumu'ah prayed (only `zohar_4_farz`, only on Fridays).
- `zohar_4_farz` is shared: on a Friday, `3` = Jumu'ah, `1` = 4 farz Zohar prayed instead, `2` = that 4 farz made up. A Friday cannot hold both by construction.
- Absent day = all zeros. A day the user cleared back to zeros is **kept** (with its `u`), never deleted, so sync merges cannot resurrect old data.
- Updating a box: in one IndexedDB transaction, load the day string, change the one character, save the whole string with a new `u`.
- Validation (`slots.js` `validValue`): value 0 to 3; `2` only on farz boxes; `3` only on `zohar_4_farz` on a Friday. All writes and imports go through it.
- Meta record: `startDate`, `startDateUpdated`, `onboarded`, `lastExport`, and `sync` state (`enabled`, `lastSync` ms, `folderId`, per-file `versions` and `hashes`, `lastError`).
- Browser-only UI prefs (`localStorage`, key `salah-tracker.prefs`, cached in memory): last viewed calendar month and the "recently made up" list stay on this browser; `redSunnah` and `redNafl` (with `prefsUpdated`) are synced and included in export/import.
- Database: IndexedDB `salah-tracker`, stores `days` (key `d`) and `meta` (key `k`, single record `main`). Changing the schema means bumping the DB version in `db.js`.

### Export and import file

```json
{ "v": 2, "exportedAt": 1796000000, "startDate": "2026-01-01", "startDateUpdated": 1796000000, "prefs": { "redSunnah": true, "redNafl": false }, "prefsUpdated": 1796000000,
  "days": { "2026-11-28": ["11110110000000000", 1796000000] } }
```

- Export is the whole data set. Version 1 files (`days` values are plain strings, no timestamps) are still accepted; their days count as `u = 0`.
- Import **merges** per day, newest `u` wins, then normal sync runs on its usual schedule. Import never uploads by itself.
- Start date: the newer `startDateUpdated` wins; a start date the user never set always yields to the imported one. The synced checkboxes follow the same newest-wins rule via `prefsUpdated`.
- `u` values more than a day in the future are clamped (wrong device clocks).

## 4. Rules

- Rollover is local midnight in the browser's timezone. Nothing runs at midnight: "missed" is derived when a day is in the past.
- Past day (before today, on or after `startDate`), farz box at 0 → **missed** (red) and **owed**. Past witr at 0 → red, never owed. Past sunnah and nafl boxes at 0 → red in their paler shade, never owed, **only if** the matching Settings checkbox is on; otherwise they stay white. Today's unmarked boxes are white until midnight.
- Today's unmarked boxes are neutral until midnight. Days after today cannot be opened or edited; today is always fully editable.
- Days before `startDate` are hidden everywhere and never deleted. Moving `startDate` earlier reveals them again.
- Tap cycle: farz boxes 0 → 1 → 2 → 0 (missed, prayed, made up); witr, sunnat, nafl toggle 0 ↔ 1.
- Friday Zohar box shows the Jumu'ah face by default. Long-press swaps Jumu'ah ↔ 4 farz: prayed stays prayed (3 ↔ 1), made up becomes unmarked. On the Jumu'ah face a tap toggles 0 ↔ 3.
- **Owed** = past farz boxes at 0 (value 2 means made up, not owed). A missed Jumu'ah leaves `zohar_4_farz` at 0, so it is owed as a 4 farz Zohar. Made-up dates are not stored.
- **Farz streak** (Today): consecutive farz prayers on time (1 or 3), counted back from the latest due prayer. A made up (2) or missed prayer ends it. Today's trailing unmarked prayers are skipped.
- Per-prayer streak (Stats): days in a row that prayer was prayed on time.

## 5. Screens (mobile)

Bottom tabs: Home (internally `today`), Owed, Stats, Settings. The calendar is not a tab: it opens from the calendar icon in the Home top bar, and the Home tab stays highlighted while it is open. First run (not onboarded) shows a welcome card on every tab except Settings.

- **Welcome:** choose start date → "Start tracking"; or import a backup file; or "Try with sample data" (developer tools only).
- **Colours and shapes (one set for Today and Calendar, generated from `slots.js`):** prayed green, made up amber (farz only), missed red, white when unmarked. Green and red are drawn at the category's shade strength (section 2). Squares are farz and witr, circles are sunnat and nafl; solid outline for farz and strongly recommended sunnat, dashed outline for witr and optional prayers. Today boxes carry the label and rakat; calendar boxes are 20px with the same fills and outlines. There is no legend anywhere.
- **Home (a feed of days, newest first; `js/views/day.js`, scroll logic in `js/app.js`; the tab was called Today and keeps the internal id `today`):** a fixed top bar holds the "Farz streak" and "Farz owed" tiles (the owed tile opens Owed) and, at its right, the calendar icon button (named "Calendar"). The bar shows no date: each day below has its own heading, so a date in the bar would repeat it. There are no previous/next day arrows. Below the bar, scrolling with the feed: the backup banner when Drive sync needs sign-in, failed, or no backup for 7 days. Then one block per day, today first, older days below, each starting with a heading (full date, "Today"/"Yesterday"/"N days ago", and for past days "4 of 5 farz"; Fridays in the accent colour) and then five rows (Fajr to Isha), each with the prayer name on the left and its boxes on the right in a 6-column grid aligned across rows (about 44px boxes at 375px width). Every day is editable, and tapping a box works as before; long-pressing the Friday Zohar box switches Jumu'ah and 4 farz. Older days load as you scroll down, down to the start date, ending with "Tracking started on …". A window of at most 36 days is kept in the page: days are added at the bottom (and dropped from the top) or added at the top when you jumped into the past, keeping the day under your thumb in the same place (`S.feedHi`, `S.feedLo`). A floating "↑ Today" button appears after scrolling far or after a jump, and returns to today. Screen readers get an `h1` "Home" and a real `h2` per day with the full date (`aria-labelledby` on each day section). Box face: type label (Farz / Sunnat / Nafl / Witr / Jumu'ah) and rakat count. Icons: ✓ prayed, ↻ made up, ✕ missed.
- **Prayer times and cutover (`js/prayertimes.js`, the only place the formula lives; pure maths, no imports, no network, no stored tables):** from the date, a latitude and longitude and the device's UTC offset it returns approximate start times for Fajr, sunrise, Zohar, Asr, Maghrib and Isha (sun-angle method, NOAA low-precision declination and equation of time; default 18° for Fajr and Isha, Asr shadow factor 2 (Hanafi) or 1 (standard) from Settings; typically within a few minutes of timetables, which differ by method). Extreme latitudes: if the sun never reaches the Fajr or Isha angle, or never reaches them within the angle's share of the night, they are placed at that share of the night from sunrise or sunset (angle ÷ 60 of the night); if the sun never rises or sets that day (midnight sun, polar night) the same day is computed at 48° latitude with the real longitude and the result is marked approximate. **Cutover:** a prayer's time ends when the next prayer starts (Fajr ends when Zohar starts, Zohar at Asr, Asr at Maghrib, Maghrib at Isha); Isha runs to midnight because the day ends there. The only use is display: on today's row, `disp` in `js/rules.js` shows the unmarked boxes of a prayer as missed (red, subject to the sunnat/nafl red settings) once its cutover has passed, and `tick` in `js/app.js` re-renders when a cutover passes. Owed lists, streaks and stats are unchanged and still count only completed days. With no location saved, nothing changes: a day turns red at midnight. The location (`loc` {lat, lon}, rounded to 2 decimals) and the Asr rule (`asr`) are browser-only prefs, not synced or exported; they are set in Settings → Prayer times (latitude and longitude boxes, "Use my location" through the browser's geolocation permission, Asr select) or shown in the tour. Settings also lists today's approximate times for checking. Open question: ending Fajr at sunrise instead of Zohar is a common alternative.
- **Calendar:** one continuous list of days, one row per day, grouped under month headings. Left of each row, a narrow column of three lines in the same size and weight: weekday (three letters, Fridays highlighted), day number, month (three letters). Beside it, three lines of labelled 20px boxes in prayer order: "Fajr ■ ■ · Zohar ● ■ ● ●", "Asr ● ■ · Maghrib ■ ● ●", "Isha ● ■ ● ● ■ ●". The shapes match the Today tab (squares farz, dashed-outline square witr, circles sunnat and nafl), and so do the colours, so there is no legend. Days before `startDate` and after today do not appear.
  - **Scrolling:** a window of up to 6 months is in the DOM. Near the top or bottom the next older or newer month is added (the window slides, dropping the far end) and the scroll position is kept on the same day row. Bounded by the start date month and the current month.
  - **Header (sticky):** ‹ and › move to the previous or next month; the month field (native month picker) jumps to any month between the start date and today; it shows the month currently at the top while scrolling; "Today" appears when the visible month is not the current one.
  - **Landing:** opening the calendar lands on the last viewed month (saved in prefs; first time the current month), on today's row if that is the current month. 
  - There is no back button: tapping a day opens the Today feed at that day (`S.jump`, with the feed window re-centred there; everything editable); the calendar icon reopens the calendar at the last viewed month; the Today tab returns to today.
- **Owed:** total farz owed with a tile per prayer (no witr); "Latest first" lists the 5 most recent with Made up buttons. Made up moves the item to "Recently made up" (last 10, newest first) where Undo returns it to Owed.
- **Stats:** Month / Year / All time with a period picker. On-time ring, current and best farz streak, insight sentence, heatmap (farz on time per day), monthly or yearly bars, streak by prayer, missed farz by prayer, miss rate by weekday, witr/sunnat/nafl percentages, Jumu'ah count, perfect days and weeks, totals.
- **Settings:** start date, App section (version, install, offline use and updates, storage protection), two checkboxes "Show missed prayers as red" for strongly recommended sunnat and for optional prayers (stored as browser prefs `redSunnah`, `redNafl`, default on),  Google Drive backup (connect, sync now, disconnect; shows "Connected as <email>"), export, import (merge), data section: erase local data; developer tools (load sample data) appear only when developer tools are on.

### Accessibility

Binding for all future changes (see the Accessibility section of `AGENTS.md`). Current behaviour:

- **Names and states:** every box is a button with a full name ("Fajr, 2 rakat sunnat, prayed") and `aria-pressed`; future-day boxes are `aria-disabled`. Calendar rows are named with the date and a farz summary; decorative grids and charts are `aria-hidden` with equivalent text for the weekday and by-month/year charts.
- **Structure:** one `h1` per view, `h2` for sections and prayer cards, `main`, labelled `nav` with `aria-current` on the active tab, skip link, labelled date inputs.
- **Focus:** the view is re-rendered on every change, so focus is put back on the same control afterwards; after switching tab, opening a day or going back, focus moves to the page heading. The pop-up help dialog makes the page `inert`, traps Tab, closes on Escape and returns focus to its opener.
- **Long-press alternative:** on Fridays the Zohar card has a visually hidden button (visible on focus) that switches Jumu'ah and 4 farz.
- **Visual:** visible focus ring, text and box colours meet WCAG AA contrast in light and dark, touch targets are at least 40px, animations respect reduced motion, zoom is not disabled.

## 5b. Install and offline

The app is an installable web app (PWA) that opens without internet.

- **Install:** `manifest.webmanifest` (name, short name "Salah", standalone display, icons) plus the icon set in `icons/`. On Chrome the Settings → App section shows an **Install** button when the browser allows it (`beforeinstallprompt`); on iPhone Safari it shows the "Share → Add to Home Screen" steps; elsewhere, while the browser offers nothing (for example on localhost where offline use is off, or for a while after an uninstall), the row still shows and says to use the address-bar install icon or the browser menu. Once installed the row reads "Installed on this device". **Pop-up help** is its own permanent row below it (shown whenever Drive backup is set up, installed or not). A browser tab cannot see that the app is installed (no install offer, not standalone), so `js/pwa.js` remembers it in localStorage `salah-tracker.installed` (set on `appinstalled` or when opened as the app, cleared when `beforeinstallprompt` fires again, which happens after an uninstall). An installed iPhone app has storage separate from Safari; Drive backup or export/import moves data. Android Chrome shares data with the installed app.
- **Offline cache (`sw.js`):** every app file listed in `PRECACHE` is stored in a cache named after a hash of the files' contents. Same-origin GETs are answered from that cache (query strings ignored) so the app starts instantly and offline; Google sign-in and Drive requests are never touched. A file missing from the list is still cached the first time it loads online.
- **No version number to bump.** On app start (when online) and when the app returns to the foreground (at most hourly), plus Settings → Check for updates, the page sends `check` to the worker. The worker re-fetches every listed file with a conditional request (usually a 304) and hashes the result. If the hash differs from the active cache, the new set is stored as **pending** and the page shows an **Update** banner (`#update-banner`, also Settings → Update now). `apply` swaps pending to active and deletes the old cache; the page then reloads. Nothing is ever swapped while the user is working, and local data is never touched. Changing `sw.js` itself works the same way (the worker skips waiting and checks on activation).
- **Localhost:** the worker is off on localhost (and any cache is removed) so development never serves stale files. `?sw=1` turns it on and is remembered, `?sw=0` forces it off, `?sw=auto` returns to the default.
- **Storage protection:** the app asks the browser for persistent storage and Settings shows whether it was granted.
- **First-run tour and Friday tip (`js/views/tour.js`, same dialog host as the pop-up help):** once per browser, right after onboarding (or on first open for existing data), an interactive 8-step tour. Every dialog (tour, Friday tip, pop-up help) uses one **fixed-size frame** (`fx` in `js/views/modal.js`: header, scrolling body, footer), so the size never changes between steps or tabs: full screen on a phone (width up to 520px), a centred 420 by 620 box on larger screens (pop-up help 420 by 520). Each tour step has the same parts: a key pill (the control), a title (what it does), one short caption, a small working copy of the real screen on **sandbox data held only in memory** (nothing is read from or written to the user's records and nothing syncs), a permanent hint line, and a separate result line for what the last tap did (also announced through the live region). Steps: 1 tap a box (Fajr card; the farz box cycles prayed, made up, cleared); 2 shapes and colours (Isha card, six boxes, with a Now / Next prayer starts switch: unmarked boxes stay white until the next prayer starts, then an unmarked farz turns red; the hint says that without a location red appears at midnight); 3 press and hold (Friday Zohar card, switches Jumu'ah and 4 farz; a visually hidden "Switch Zohar" button after the boxes serves screen-reader and keyboard users); 4 Owed tab (tap Made up, the item moves down, Undo returns it); 5 calendar icon (tap the icon, a small calendar list appears, tap a day, a small Today screen for that day appears); 6 Settings → Location (a sample latitude, longitude and "Use my location" button; tapping fills sample numbers, nothing is asked or saved); 7 Settings → App (one line on installing for the user's own device, and a sample Install app row (tapping Install shows it as installed) and a separate Pop-up help row that is always present in the real Settings); 8 recap (key and value list, then Done). A pulsing ring marks what to try until the first tap (a steady ring when reduced motion is on). Progress dots and "Step n of 8", Back, Next, Skip (not on the last step); Esc, tapping outside and swiping also work, and ending the tour by any route sets pref `tourDone` (and `tourDay`) so it never shows again by itself. It can be replayed from Settings → App → "App tour". After the tour, the first two Fridays the app is opened on the Today tab show an "It's Friday" card (the Friday step in the same frame) once each (pref `fridayTips` holds the dates; the day of the tour does not count). Accessibility: demo boxes are real buttons with the same spoken names as the app, focus stays on the tapped box after each re-render and moves to the step title when the step changes, trying is optional, and the long-press has a button alternative. The prefs are browser-only, not synced or exported.
- **Pop-up help dialog (`js/views/modal.js`):** the Google sign-in opens in a pop-up, and some browsers (notably an installed app window on Chrome) block it. A dialog explains how to allow "Pop-ups and redirects", with a Mac (Chrome) tab and a Windows (Chrome) tab (the tab matching the user's system opens first). Its first line reads "Follow these steps if you don't see the Google pop-up when you click Connect to Drive." It only explains; the app cannot change the permission. It opens (1) right after the app is installed on a computer, when Drive backup is set up (`appinstalled`), and (2) when the user presses Connect or Sync now and Google reports `popup_failed_to_open` (error code `POPUP_BLOCKED`). It can be closed (✕, Close, Esc, tap outside) and reopened any time from the **Pop-up help** row in Settings → App. Silent background sign-in attempts never open it.
- **Version label:** `APP_VERSION` in `js/config.js` (`1.01`, `1.02`, …) is the release number; Settings shows `1.01_<fingerprint>`, where the fingerprint is the first 7 characters of the cache hash. The service worker reads `APP_VERSION` out of the cached `config.js`, so the update bar can say "Version 1.02 is ready". The number is bumped by hand, only after the developer confirms it (see AGENTS.md); forgetting only makes the label stale, updates still arrive.
- **Connect and Sync buttons:** while a sync is running they are disabled and read "Connecting…" or "Syncing…".
- **Cache list rule:** when a file the app loads is added, renamed or removed, update `PRECACHE` in `sw.js` (and the icon script if icons change).
- State of the cache (`active`, `pending`) lives in the Cache Storage entry `salah-meta`; cache names are `salah-app-<hash>`.

## 5c. Search engine visibility

- **Pages:** `index.html` (the app), `about.html` (indexable explanation and FAQ), `privacy.html`. Each has a title, description, canonical link and robots tag; `index.html` and `about.html` also have Open Graph and Twitter tags and JSON-LD (`WebApplication`, and `FAQPage` mirroring the visible FAQ).
- **Crawlable text:** `index.html` ships a short visible intro inside `#view` (heading, summary, links to About and Privacy) that the app replaces when it starts, so crawlers that do not run JavaScript still see content. The welcome card and the Owed tab use the natural words "namaz" and "qaza".
- **Editing guide:** `SEO.md` lists every place keywords and descriptions live.
- **Keywords:** English and Roman Urdu terms (namaz, qaza namaz ka hisab, chhooti hui namaz, panj waqta namaz, farz, sunnat, nafl, witr, jumma, spelling variants such as Zuhr/Dhuhr, Asr/Asar, Fajr/Fajar) are used in the title, headings, `about.html` text and FAQ. Roman Urdu paragraphs carry `lang="ur-Latn"`. The `keywords` meta tag is kept short and is not relied on. Do not claim features the app does not have (no prayer times, no reminders).
- **`sitemap.xml`** lists the three pages with absolute URLs. There is no `robots.txt` because it would not be at the host root.
- **Base address** `https://quranicphrases.github.io/salah-tracker/` appears in the canonical links, Open Graph tags, JSON-LD and `sitemap.xml`; change all of them if it moves.
- **Verification tags** for Google and Bing are added to `index.html` by the owner (see README, "Search engines").

## 6. Google Drive backup

No backend. The page signs in with Google Identity Services (token model) and calls the Drive REST API directly. Scope `drive.file`: the app sees only files it created. Files live in a visible Drive folder named `salah-tracker`.

### Files in the folder

| File | Content |
|---|---|
| `salah-YYYY.json` | One year: `{ v, year, days: { "YYYY-MM-DD": [string17, u] } }` (about 16 KB for a full year) |
| `settings.json` | `{ v, startDate, startDateUpdated, prefs, prefsUpdated }`: the start date and the two "show missed as red" checkboxes (`redSunnah`, `redNafl`). Each group has its own timestamp and the newer one wins. A group is only written once the user has changed it, so an untouched device never overrides another. |

Yearly files: bytes are not the cost, calls are. A normal sync touches one file; restoring 30 years is one listing plus at most 30 downloads. Drive's batch endpoint cannot carry file content, so downloads are plain parallel requests.

### When it syncs

- On app open (and when the tab returns to the foreground, and on a 1-minute tick): if sync is enabled and the last successful sync is more than 24 hours old. Tried silently first.
- Settings → **Sync now** (interactive: may open the Google popup).
- Losing up to a day of marks on a wiped device is accepted.
- The first connect shows a warning: use backup on one device only (newest edit per day wins), sync runs at most daily, and non-Chrome browsers may require signing in to Google each time.

### Algorithm (`sync/sync.js`)

1. Get a token (silent when not interactive). A failure that needs the user sets status `needs-login`; the Today banner offers "Sign in".
2. Take a cross-tab lock (`navigator.locks`); reload local data from IndexedDB.
3. Ensure the folder (cached id if still valid, else find, else create). List its files once.
4. **Pull:** download only files whose Drive `version` differs from the one recorded last time (and duplicates). Merge their days per day, newest `u` wins. Start date: newer `startDateUpdated` wins. Duplicate files with the same name are merged then deleted.
5. **Push:** build each year file from local data, canonical JSON, hash it. Upload only files whose hash differs from the recorded Drive hash, or which do not exist on Drive.
6. Record versions, hashes, `lastSync`. Failures keep the previous `lastSync`, record `lastError`, and retry on the next trigger. Rate limits and 5xx retry with backoff.

Merge granularity is the whole day (all 17 boxes), not per box. Concurrent uploads from two devices are not atomic; the device that loses still holds its newer days and the next sync repairs it.

### Google setup (one time, done by the developer)

1. Google Cloud console → new project → enable the Drive API → OAuth consent screen (External; fill only app name and the two emails). Keep it in Testing with test users, or publish to Production, which may need a verified custom domain for the branding links (`github.io` cannot be verified). `drive.file` is a non-sensitive scope.
2. Credentials → OAuth client ID → Web application. Authorized JavaScript origins: the GitHub Pages origin and `http://localhost:5173` for development.
3. Put the client ID in `js/config.js` (`GOOGLE_CLIENT_ID`). It is public, not a secret.

Until the ID is set, Settings shows that Drive backup is not set up and everything else works.

### Developer tools switch

Sample data is a developer aid, not a product feature. `DEV` (`js/dev.js`) decides whether it is offered: `?dev=1` / `?dev=0` in the URL (remembered per browser; `?dev=auto` clears it) wins; otherwise `DEV_TOOLS` in `js/config.js` (`'auto'` = localhost only, or `true` / `false`). The same code is deployed to GitHub Pages and used locally; on Pages the tools are off unless someone adds `?dev=1`. The action handlers re-check `DEV`.

## 7. Code architecture

```text
index.html ─► js/app.js (state, routing, events)
                 │
                 ├─► views/*      build HTML strings, read only
                 │      └─► rules.js (derived state) ─► store.js (cache + merge) ─► db.js (IndexedDB)
                 ├─► interactions.js  tap / long-press ─► store.setBox
                 └─► sync/*       sync.js ─► auth.js, drive.js ; sync.js ─► store.js
```

Dependency rules (a DAG; never import upwards):

- `db.js` knows IndexedDB only. `store.js` is the only module that writes data and the only one that touches `db.js`.
- `rules.js` is pure derivation over `store` reads. No DOM, no writes.
- `views/*` return HTML strings from state; they never write. All writes happen in `app.js` actions or `interactions.js`, through `store`.
- `sync/drive.js` knows Drive's wire format only. `sync/auth.js` knows Google sign-in only. `sync/sync.js` is the only place that combines them with `store`.
- `slots.js` and `dates.js` are leaf modules (`slots.js` may import `dates.js`).
- Every handler, view and store call must be safe to call repeatedly; renders replace the whole view and keep scroll position.

## 8. Repo map

| Path | Purpose |
|---|---|
| `index.html` | Shell: view container, tab bar, hidden file input, loads `js/app.js` |
| `css/app.css` | All styles; CSS variables, automatic dark mode |
| `js/config.js` | Google client ID, scope, folder name, sync interval, format version, `DEV_TOOLS` default |
| `manifest.webmanifest` | Install metadata: names, colours, icons |
| `sw.js` | Service worker: hash-named offline cache, update check, apply |
| `icons/` | App icons (`icon.svg` source design; PNGs generated by `tools/make_icons.py`) |
| `tools/make_icons.py` | One-off script that draws the PNG icons (standard library only) |
| `js/pwa.js` | Service worker registration, install prompt, update flow and state for Settings and the banner |
| `js/dev.js` | Developer-tools switch (`DEV`): config default, `?dev=1` / `?dev=0` / `?dev=auto` URL override remembered in the browser |
| `js/dates.js` | Local-date helpers and formatting |
| `js/slots.js` | Single source of truth: prayer-scale categories (shape, outline, shade, owed/make-up rules), the 17 boxes, lookups, generated category CSS, `validValue` |
| `js/db.js` | IndexedDB wrapper |
| `js/store.js` | In-memory cache, `setBox`, per-day merge, export/import, sample data, prefs, cross-tab broadcast |
| `js/prayertimes.js` | Approximate prayer start times and cutovers from latitude and longitude (pure functions) |
| `js/rules.js` | `disp` (with today's cutover), owed list, streaks, stats aggregation |
| `js/state.js` | Transient UI state |
| `js/interactions.js` | Tap cycle and Friday long-press behaviour |
| `js/app.js` | Render loop, action handlers, calendar infinite scroll, long-press wiring, rollover and auto-sync ticks, boot |
| `js/views/day.js` | Today / day view, welcome card, backup banner |
| `js/views/calendar.js` | Calendar view (opened from Today): month window, day rows, month sections |
| `js/views/tour.js` | First-run tour steps and the Friday tip dialog (uses the shared fixed-size frame from `modal.js`) |
| `js/views/modal.js` | Pop-up help dialog (Mac and Windows tabs) |
| `js/views/owed.js` | Owed tab and recently-made-up list |
| `js/views/stats.js` | Stats tab |
| `js/views/settings.js` | Settings screen |
| `js/sync/auth.js` | Google Identity Services token handling |
| `js/sync/drive.js` | Drive REST calls |
| `js/sync/sync.js` | Pull, merge, push orchestration and status |
| `.claude/launch.json` | Dev server (`python3 -m http.server 5173`) |
| `sitemap.xml` | Sitemap of the three public pages, submitted in Search Console and imported by Bing |
| `SEO.md` | Where to change search keywords, titles and descriptions, and how |
| `about.html` | Static home page for the Google consent screen: what the app does, links to the app and privacy policy |
| `privacy.html` | Static privacy policy (data stays in the browser; optional Drive backup with the `drive.file` scope only) |
| `README.md` | Run locally, deploy to GitHub Pages, Google Drive setup and troubleshooting |
| `.gitignore` | Ignores `.DS_Store` and local Claude settings |

### Common change locations

- **Add or change a screen:** a function in `js/views/`, route it in `app.js` `render`, update section 5 and 8.
- **Change what a value means or a rule:** `rules.js` and `interactions.js`, plus section 4 of this file.
- **Change the stored format:** `slots.js`, `store.js` (parse/export), `sync/sync.js`, bump `FORMAT_VERSION`, update section 3.
- **Change sync behaviour:** `sync/sync.js` only (wire details in `drive.js`), update section 6.

## 9. Decision log

| Decision | Why |
|---|---|
| No backend | Data only changes while the app is open, so there is nothing to run in the background; a backend would only hold refresh tokens |
| `drive.file` scope, visible `salah-tracker` folder | Non-sensitive scope; the user can see their files |
| One yearly file | Few calls; 16 KB is nothing; merging is per day regardless |
| Sync once per 24 h on open + manual | Loss of a day is acceptable; midnight does not change data and a closed tab cannot run anything |
| Newest edit per day wins | Single-device use expected; warn on enable |
| Zero days are kept | Tombstones, so merges cannot resurrect cleared days |
| Import merges, does not replace | Same newest-wins rule everywhere |
| Missed is derived, never stored | No midnight job; owed is just a count of zeros |
| Witr cannot be made up | Stored values for it are only 0 and 1 |
| Prayer categories live in one table (`slots.js`) | Shapes, shades and rules are changed in one place and reused by every view |
| Missed sunnat / optional shown red by checkbox | Some users want the pressure, some want a quiet white box |
| Made-up dates not stored | Keeps the data small; amber box on the original day is enough |
| Browser lock around sync | Two tabs must not sync at once |
| Tab bar fixed to the viewport (`position:fixed` on `#app`) | `100dvh` could be taller than the visible area in an installed app after a reload, hiding the tab bar |
| Connected Google email is shown in Settings, stored only in local sync state | Users should see which account backs up; fetched with Drive `about.get` on each sync (best effort), never written to Drive files or exports, cleared on disconnect and erase; privacy.html says so |
| Release number is bumped by hand and confirmed by the developer | A readable "1.01" for users; the content fingerprint still drives updates, so a missed bump is harmless |
| ES modules, no libraries | Simple hosting, no supply chain |
| Offline cache named by content hash, checked at startup | Updates without remembering to bump a version; the app never changes under the user mid-session |
| GitHub Pages deploys from the `release` branch | Work is pushed to `main`; the developer merges a pull request main → release to publish |

## 10. Deferred

Deprioritised, not planned soon: tablet and desktop layouts; prayer times, day rollover and reminders; bulk marking of day ranges; per-box merge; File System Access auto-save; keyboard shortcuts. Dropped: an "excused" value.

Planned, in order: finish accessibility with a Lighthouse report run by the developer in Chrome DevTools (high; the code work is done); larger text for older eyes (medium).

For rollover since prayer times are repeated every 365 days for a given location. The user can share the location with the application or manually enter city name in settings. for every major city we will have a csv file  deployed with the ui. these csv files will be cached indefinitely they will hardly ever change so very few loads per year. timings here will be used for rollover. for this first we need to find a site which we can crawl and extract all the data. or which has got some apis to extract or downlod all this data. we will have to create a script to download the data correctly for as many cities as possible.
Today tab should become Track tab. (The Today tab is now a scrolling feed of days, newest first; a "current prayer and next 4" view remains an idea.)
Allow weekly stats and graph showing different metrics (count of owed )
Save updated timestamp as long similar to system.currentTimemillis. if this decreases storage size.

Medium priority, not started: a Compete tab where users compare stats (who prays most, who misses fewest). Compete needs shared data between users, which the no-backend design cannot do today; it would need a server or shared Drive folders and an opt-in privacy model, so design it first before building.

# AGENTS.md

## Purpose

salah-tracker is a mobile-first, static web app: an attendance register for the five daily prayers (farz, witr, sunnat, nafl). Data lives in the browser (IndexedDB) and can be backed up to the user's own Google Drive straight from the page. There is no server of ours.

This document explains how AI coding agents should work in this repository.

## Critical: design.md is the source of truth

[`design.md`](design.md) describes the product rules, data model, screens, sync algorithm, architecture and repo map. Read it before changing code.

- Write and change code **as the design says**.
- If code changes behavior, data format, structure, files or a decision, **update `design.md` in the same change**: the relevant section, the repo map (section 8) for new or moved files, and the decision log (section 9) when a decision is added or reversed.
- If the design is wrong or incomplete for what you need, change the design first, then the code. Do not leave the two disagreeing. A change is not complete until `design.md` matches.

## General Working Principles

- Follow existing patterns before introducing new ones; keep changes focused and minimal.
- Keep the module layering from design.md section 7: `views` → `rules` → `store` → `db`; `sync/sync.js` → `store`, `auth`, `drive`. Never import upwards. Views never write.
- All data writes go through `store.js` (`setBox`, `mergeRecords`, `importMerge`, `saveSync`, ...). Never touch IndexedDB or `localStorage` data from elsewhere.
- No build step and no dependencies: plain HTML, CSS and ES modules. The only external script is Google's sign-in script, loaded lazily by `sync/auth.js`. If a package were ever unavoidable it must come from the Equinix Nexus npm registry (`https://nexus.equinix.com/repository/Equinix-NPM-Release/`), pinned and vendored; never from a public registry or CDN.
- Run locally with `python3 -m http.server 5173` (ES modules need http, not `file://`). Developer-only features (sample data) must be gated by `DEV` from `js/dev.js`; the same code is deployed to GitHub Pages. See `README.md` for run, deploy and Google setup steps; keep it current.

## Offline cache

`sw.js` precaches the files listed in its `PRECACHE` array. Whenever you add, rename or remove a file that the app loads (JS module, CSS, HTML, icon, manifest), update `PRECACHE` in the same change. There is no version number to bump: the cache is named from a hash of the files. Never cache or intercept cross-origin requests (Google sign-in, Drive). Do not regenerate or hand-edit PNG icons; change `tools/make_icons.py` and `icons/icon.svg` together and rerun the script.

## Release version

`APP_VERSION` in `js/config.js` is the release number (`1.01`, `1.02`, ...). Settings shows it as `1.01_<fingerprint>`. When a change is user-visible, tell the developer what changed and **ask them to confirm the new version number before you change it**. Never bump, reset or skip a number silently. Updates are detected by content, so this number is a label for people, not what makes updates work.

## Search visibility

Public pages keep their title, description, canonical link and structured data. When adding a public page, add it to `sitemap.xml` and link it from `about.html`. Keep claims truthful (no prayer times or reminders). [`SEO.md`](SEO.md) lists where every keyword, title and description lives and how to edit it; read it before changing search wording and keep it current when those places move. If the site address changes, update every place listed in `design.md` section 5c.

## Accessibility (required for every UI change)

The app must stay fully usable by blind users (screen readers: VoiceOver, TalkBack, NVDA), keyboard-only users and people with low vision. The checklist is in `design.md` section 5 ("Accessibility"); treat it as part of "done" for any new or changed screen, control, colour or text. Before finishing a UI change:

- **Names:** every button, icon, input and graphic has an accessible name (`aria-label` or visible text) that says what it does and its state; icons and decorative graphics are `aria-hidden`. Never rely on colour, shape or position alone: the state must also be in text.
- **Structure:** one `h1` per view, `h2` for sections, real `button`/`a`/`input` elements (no clickable `div`), labelled inputs, `aria-pressed`/`aria-current` for toggles and the active tab.
- **Charts and grids:** visual-only data gets an equivalent text version for screen readers.
- **Focus:** every re-render keeps focus on the same control or moves it to the page heading after navigation; dialogs trap focus, make the page `inert`, close on Escape and return focus. Any gesture-only action (long-press, swipe) needs a keyboard and screen-reader alternative.
- **Visual:** visible focus ring, text contrast at least 4.5:1 in light and dark mode, touch targets at least 40px, respect reduced motion, never disable zoom. Do not add custom keyboard shortcuts (they clash with screen readers).
- **Verify:** check the change in the browser (accessible names, focus after interaction, contrast) and update the Accessibility section of `design.md` when behaviour changes. Lighthouse Accessibility should stay at 100.

## Tests

Do not add or modify test cases for now unless explicitly requested.

## Data Invariants (do not weaken)

- A day is a 17-character string of `0`-`3`, one per box, in the permanent order in `slots.js`. Never reorder, insert or remove boxes without a format version bump and a migration.
- Values: `0` not marked, `1` prayed, `2` made up (farz only), `3` Jumu'ah (`zohar_4_farz`, Fridays only). Every write and import passes `validValue`.
- "Missed" and "owed" are derived (past day, farz at 0, on or after the start date). Never store them.
- Days that become all zeros are kept, never deleted (merge tombstones). Absent day means all zeros.
- Date keys are browser-local `YYYY-MM-DD` strings, never UTC.
- Every day edit sets its `u` (epoch seconds). Merges are per day, newest `u` wins; ties keep local. Import merges, it does not replace.
- Start date hides data, never deletes it.

## Sync Invariants

- No backend, no secrets. The Google client ID in `js/config.js` is public.
- Always pull before push. Upload only files whose content hash differs from the recorded Drive hash, or which are missing on Drive.
- Only one sync at a time across tabs (`navigator.locks`). Automatic sync is at most once per 24 hours; manual Sync now is always allowed.
- A failed sync must never advance `lastSync` and must never lose local data.
- Never log or display tokens, and never put user data in URLs.

## Code Documentation Style

- Keep inline comments minimal: a brief single line only where logic is non-obvious.
- Explain behavior, flows and rules in `design.md`, not in code.
- Repository structure belongs in `design.md` section 8, not in file headers beyond one line.

## UI Conventions

- Mobile first; layouts must work from 320px wide. Colors come from the CSS variables in `css/app.css` and must work in light and dark mode.
- Views return HTML strings and use `data-a` attributes for actions; handlers live in `app.js`. Escape nothing that is not user text; user-entered text does not exist in this app today, so keep it that way or add escaping.
- Follow the Accessibility section above.
- Use plain, sentence-case copy. Avoid "please", "successfully" and exclamation marks.

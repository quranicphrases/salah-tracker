# Salah tracker: free namaz tracker and qaza namaz register

A mobile-first web app that works like an attendance register for the five daily prayers: which farz, witr, sunnat and nafl you prayed, missed, or made up, day by day, for years. Everything is stored in your own browser, with optional backup to your own Google Drive. There is no server.

- Behaviour, data format and code structure: [design.md](design.md) (the source of truth).
- Where to change search keywords and wording: [SEO.md](SEO.md).
- Rules for AI coding agents: [AGENTS.md](AGENTS.md).

It is a static site: plain HTML, CSS and JavaScript modules. No build step and no npm packages.

## Run locally

You need Python 3 (already on macOS and most Linux). ES modules do not work from `file://`, so serve the folder:

```bash
cd salah-tracker
python3 -m http.server 5173
```

Open <http://localhost:5173>.

- **Developer tools** (the "Try with sample data" button on the welcome screen and "Load sample data" in Settings) are on automatically on `localhost` and off everywhere else. To force them:
  - `?dev=1` on any URL turns them on and the browser remembers it (example: `https://<you>.github.io/salah-tracker/?dev=1`).
  - `?dev=0` turns them off and the browser remembers that too (even on localhost).
  - `?dev=auto` clears the remembered choice and goes back to the default.
  - The default is `DEV_TOOLS` in `js/config.js`: `'auto'` (on for localhost only), or `true` / `false`.
- **After editing a file** the browser may show an old copy. Do a hard reload (Cmd+Shift+R on Mac, Ctrl+Shift+R elsewhere).
- Your data lives in this browser's IndexedDB for the page's origin (`http://localhost:5173` is a different origin from your GitHub Pages address, so they never share data). Settings → Erase local data starts over.

## Search engines (Google and Bing)

The pages carry titles, descriptions, canonical links, social tags and structured data, and `about.html` has plain-language text and an FAQ in English and Roman Urdu (namaz, qaza namaz ka hisab, farz, sunnat, nafl, witr, jumma and so on). `sitemap.xml` lists the three pages. A `robots.txt` is not used: crawlers only read it at the very root of `github.io`, which you do not control.

To change keywords, titles or descriptions, see [SEO.md](SEO.md), which lists every place and the editing rules.

Do this once after deploying (nothing here can be done from the code):

1. **Google:** open <https://search.google.com/search-console> → *Add property* → choose **URL prefix** (not "Domain") → enter `https://quranicphrases.github.io/salah-tracker/` → verify with the **HTML tag** method: copy the `<meta name="google-site-verification" ...>` line into the `<head>` of `index.html` (there is a comment marking the spot), push, wait for the deploy, press *Verify*.
2. **Submit the sitemap:** Search Console → Sitemaps → enter `sitemap.xml` → Submit.
3. **Ask for indexing:** Search Console → URL inspection → paste each of the three page addresses → *Request indexing*.
4. **Bing:** open <https://www.bing.com/webmasters> → sign in → *Import* → *Google Search Console* → pick the site. This brings the site and its sitemap across; no second verification is needed.
5. **Give it a link:** on the GitHub repository page, click the gear next to *About*, set **Website** to the Pages address and add topics such as `namaz`, `salah`, `qaza`, `prayer-tracker`, `islam`, `pwa`.
6. **Check later:** search for `site:quranicphrases.github.io/salah-tracker` (pages appear in days to weeks), then for "namaz tracker", "qaza namaz ka hisab" and "salah tracker".

Good to know:

- Google and Bing ignore the `keywords` meta tag for ranking; the words that matter are in the title, headings and visible text, which is where they are.
- A new page on a shared `github.io` address ranks slowly and low at first. A custom domain, links from other sites, and real content over time are what move it up.
- If the web address ever changes, update it in `index.html`, `about.html`, `privacy.html` and `sitemap.xml`.

## Install and offline

- On Chrome (Android or desktop) open Settings → App → **Install**, or use the browser's install icon in the address bar. On iPhone use Safari → Share → **Add to Home Screen**. An app added to the iPhone home screen has its own storage, separate from Safari.
- After the first visit the app opens without internet. Your marks are saved on the device either way.
- **Updates need no action from you.** When you open the app online it quietly checks for changes. If the files changed, a bar says "A new version is ready" with an **Update** button (also in Settings). Until you tap it, nothing changes under you. Do not add a version number anywhere.
- **Local development:** the offline cache is off on `localhost` so you never see stale files. To try it: `http://localhost:5173/?sw=1` (remembered), then `?sw=auto` to go back. Test offline by stopping the server and reloading.
- To test an update: change any app file, reload, then Settings → Check for updates → Update now.
- **Version:** Settings shows `1.01_ab12cd3`: the release number from `APP_VERSION` in `js/config.js`, then a fingerprint of the app files. Bump `APP_VERSION` by hand for each release; the update bar then says "Version 1.02 is ready".
- The icons are generated by `python3 tools/make_icons.py` (standard library only). Edit the script and `icons/icon.svg` together.

## Accessibility check

Open the deployed (or local) app in Chrome → DevTools (F12) → **Lighthouse** tab → tick *Accessibility*, *Best practices*, *SEO* (and *Performance*) → *Analyze page load*, once with Mobile and once with Desktop. Fix anything under 100 in Accessibility and note the rest. Also try the app with the keyboard only (Tab, Enter, Space) and with VoiceOver (Cmd+F5 on Mac) or TalkBack. Details of what the app does for accessibility are in [design.md](design.md) section 5.

## Deploy to GitHub Pages

GitHub Pages serves this folder as it is. No build, no workflow file.

1. **Create the repository** on GitHub (for example `salah-tracker`). Use a public repository: Pages on private repositories needs a paid GitHub plan.
2. **Push the code** from this folder:

   ```bash
   git init -b main
   git add .
   git commit -m "Salah tracker"
   git remote add origin https://github.com/<your-username>/salah-tracker.git
   git push -u origin main
   ```

3. **Turn on Pages:** repository → Settings → Pages → *Build and deployment* → Source: **Deploy from a branch** → Branch: **release**, folder **/ (root)** → Save. (Create the `release` branch first: `git push origin main:release`. Pages never deploys from `main`, so day-to-day pushes do not go live.)
4. **Wait about a minute.** The Pages screen then shows your address: `https://<your-username>.github.io/salah-tracker/`. Open it.
5. **Releasing:** always push work to `main`. To go live, open a pull request on GitHub from `main` into `release` and merge it. Pages redeploys in a minute or two; do a hard reload to see changes. Use *Create a merge commit* or *Rebase* if you want `release` to stay identical to `main`.

Things to know:

- The address is the identity of your data. Browser storage belongs to the origin (`https://<you>.github.io`), so keep using the same address. If you move to a custom domain later, export your data first (Settings → Export) and import it on the new address, or turn on Drive backup before moving.
- Google sign-in (Drive backup) only works on origins you list in Google Cloud (see below), and needs `https`, which GitHub Pages provides.

## Google Drive backup (optional)

The app can back up to a folder named `salah-tracker` in your own Google Drive. It talks to Google straight from the browser; there is no backend. Until you add a Google client ID, Settings shows "Drive backup not set up" and everything else works.

You do this once, as the developer:

1. **Use a personal Google account** for the Google Cloud project if you can. Work or school accounts often block creating projects or external apps.
2. Go to <https://console.cloud.google.com> and sign in. Top bar → project picker → **New project** → name it `salah-tracker` → Create. Make sure it is the selected project.
3. **Enable the Drive API:** menu → APIs & Services → **Library** → search "Google Drive API" → open it → **Enable**.
4. **Set up the consent screen** (menu → APIs & Services → **OAuth consent screen**, which Google now also calls *Google Auth Platform*):
   - App name: `Salah tracker`. User support email and developer contact email: your email.
   - Audience / User type: **External**.
   - Data access / Scopes: **Add or remove scopes** → find `.../auth/drive.file` ("See, edit, create and delete only the specific Google Drive files you use with this app") → add it. This is the only scope the app uses, and Google counts it as non-sensitive.
   - **Branding page:** the repo has `about.html` (use as *Application home page*) and `privacy.html` (use as *Application privacy policy link*), both linked from Settings. Fill in the required items: app name, user support email, and the developer contact email (at the bottom). Leave the logo, home page, privacy policy, terms and authorized domains empty. Google reviews branding only when you add those, and they must sit on a domain you own and can verify, which `github.io` is not.
5. **Choose how to run the app:**
   - **Testing (simplest, fine for yourself and family):** leave the app in *Testing*. Under Audience → Test users, add the Google accounts that will use it (up to 100). Everyone sees a one-time "Google hasn't verified this app" screen (Advanced → Continue), and each person has to allow access again about every 7 days.
   - **In production (anyone can sign in, no weekly re-allow):** click **Publish app** on the Audience page. If the console insists on a home page, privacy policy link or authorized domain first, you need a custom domain you own: point GitHub Pages at it (repository Settings → Pages → Custom domain), verify it in Google Search Console, add it as an authorized domain, and add it to the client's JavaScript origins. Use Testing until then. Move to the custom domain before you have data, because browser data is tied to the web address.
6. **Create the client ID:** APIs & Services → **Credentials** → **Create credentials** → **OAuth client ID** → Application type **Web application** → name `salah-tracker web`.
   - **Authorized JavaScript origins** (origin only: no path, no trailing slash) – add both:
     - `http://localhost:5173`
     - `https://<your-username>.github.io`
   - Leave **Authorized redirect URIs** empty (not used).
   - Create. Copy the **Client ID** (looks like `123456-abc.apps.googleusercontent.com`). Ignore the client secret; the app never uses it.
7. **Put the Client ID in the code:** open `js/config.js` and set

   ```js
   export const GOOGLE_CLIENT_ID = '123456-abc.apps.googleusercontent.com';
   ```

   The client ID is public by design, so it is safe to commit. Push the change.
8. **Test:** open the app → Settings → Google Drive backup → **Connect** → read the warning → pick your Google account → allow access. Settings shows the last sync time, and a `salah-tracker` folder with `salah-2026.json` (and `settings.json`) appears in Google Drive.

Troubleshooting:

| Message | Cause and fix |
|---|---|
| `Error 400: origin_mismatch` | The address you opened is not in *Authorized JavaScript origins*. Add it exactly (scheme + host + port, no path). Changes can take a few minutes to apply. |
| `Access blocked ... has not completed verification` or `not a test user` | The app is in *Testing* and your account is not listed. Add it under Audience → Test users (or publish the app). |
| `accessNotConfigured` or a 403 mentioning the Drive API | Step 3 was skipped. Enable the Google Drive API in the same project. |
| Popup does nothing | The browser blocked the popup. The app shows a help dialog with the steps for Chrome on Mac and Windows (also under Settings → App → Pop-up help once installed). Allow pop-ups and press Connect again. |
| "Sign in" banner on Today | Google sign-in is only remembered for about an hour and silent re-sign-in does not always work (more often outside Chrome). Tap the banner's button to sign in again. |

Privacy: the app only sees files it created itself in that folder, nothing else in your Drive.

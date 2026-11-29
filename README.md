# Salah tracker

A mobile-first web app that works like an attendance register for the five daily prayers: which farz, witr, sunnat and nafl you prayed, missed, or made up, day by day, for years. Everything is stored in your own browser, with optional backup to your own Google Drive. There is no server.

- Behaviour, data format and code structure: [design.md](design.md) (the source of truth).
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

3. **Turn on Pages:** repository → Settings → Pages → *Build and deployment* → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → Save.
4. **Wait about a minute.** The Pages screen then shows your address: `https://<your-username>.github.io/salah-tracker/`. Open it.
5. **Updating:** commit and push to `main`. Pages redeploys in a minute or two. Do a hard reload to see changes.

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
| Popup does nothing | The browser blocked the popup. Allow popups for the site and press Connect again. |
| "Sign in" banner on Today | Google sign-in is only remembered for about an hour and silent re-sign-in does not always work (more often outside Chrome). Tap the banner's button to sign in again. |

Privacy: the app only sees files it created itself in that folder, nothing else in your Drive.

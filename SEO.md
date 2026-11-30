# SEO.md: where to change search keywords and wording

How to update what Google and Bing see. Rules and the reasons behind them are in [design.md](design.md) section 5c. Line numbers drift; search for the quoted text.

## What counts most

Search engines rank on the title, headings and visible text. The `keywords` meta tag is kept but not relied on. After any change here the offline cache sees changed files and shows the update bar to users; ask the developer to confirm a version bump (see AGENTS.md).

## Where each thing lives

| What | File | Look for |
|---|---|---|
| App page title, description, keywords | `index.html` | `<title>`, `name="description"`, `name="keywords"` (near the top of `<head>`) |
| App social share text | `index.html` | `og:title`, `og:description`, `twitter:title`, `twitter:description` |
| App structured data (name, alternate names, keywords) | `index.html` | `<script type="application/ld+json">` with `WebApplication` |
| Text crawlers read before the app starts | `index.html` | `<div class="intro">` inside `<main id="view">` |
| About page title, description, keywords | `about.html` | `<title>`, `name="description"`, `name="keywords"` |
| About page share text | `about.html` | `og:title`, `og:description` |
| About page body, English and Roman Urdu | `about.html` | the `<h1>`, paragraphs with `lang="ur-Latn"`, and the FAQ list |
| FAQ structured data | `about.html` | `ld+json` with `FAQPage` |
| Privacy page title and description | `privacy.html` | `<title>`, `name="description"` |
| Words inside the app (welcome card, "Farz owed (qaza)") | `js/views/day.js`, `js/views/owed.js` | welcome text; owed heading |
| Installed app name and description | `manifest.webmanifest` | `name`, `short_name`, `description` |
| Page list for crawlers | `sitemap.xml` | one `<url>` per public page |
| Verification tag from Search Console | `index.html` | comment marking the spot in `<head>` |
| Repository About text and topics | GitHub repository page | gear next to About (not in the code) |

## How to edit

1. **Keywords meta tag:** comma-separated phrases, most important first, English and Roman Urdu together (for example `qaza namaz ka hisab`). Keep it to 20 or so.
2. **Title:** under about 60 characters, main phrase first. **Description:** under about 155 characters, plain sentence with the main phrases.
3. **FAQ:** the question and answer text in the `FAQPage` JSON-LD must match the visible FAQ on the page word for word. Change both together. The JSON must stay valid (quotes escaped, no trailing commas).
4. **Roman Urdu text** goes in elements with `lang="ur-Latn"`.
5. **Spelling variants** to cover somewhere in visible text: Zuhr/Zohar/Dhuhr, Asr/Asar, Fajr/Fajar, namaz/salah/salat, qaza/qadha/kaza, jumma/jumu'ah.
6. **Truth:** do not claim features the app lacks (no prayer times, no reminders, no accounts).
7. **New public page:** add it to `sitemap.xml`, link it from `about.html`, and add it to `PRECACHE` in `sw.js`.
8. **Address change:** update `index.html`, `about.html`, `privacy.html` and `sitemap.xml` (canonical, `og:url`, JSON-LD, sitemap), and re-add the site in Search Console.

## After publishing

Search Console → URL inspection → paste the page → *Request indexing*. Changes show in results after days to weeks.

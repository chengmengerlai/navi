[![Build Status](https://app.travis-ci.com/chengmengerlai/navi.svg)][travis-ci]
[![Website](https://img.shields.io/website-up-down-green-red/https/navi.euarne.com.svg)][website]
[![License](https://img.shields.io/github/license/chengmengerlai/navi.svg)][license]
[![Last Commit](https://img.shields.io/github/last-commit/chengmengerlai/navi.svg)][commit]

# Euarne Navigation
A Light-Weight and Configurable Navigation [Website][website] Framework

## :triangular_ruler: Design Philosophy
This project is a [Jekyll][jekyll]-powered website, which is built based on [Fomantic UI][fomantic] web framework, and deployed **previously** using [GitHub Pages][github-pages] (while currently running on a [Vercel][vercel], with a static [GitHub Pages][github-pages] mirror at [navigation.euarne.com](https://navigation.euarne.com)).

The whole project is designed and built with high flexibility of configuration and customization.
You can either configure it by modifying the `_config.yml` file or customize it by replacing the content of the `*.yml` files in the `_data` folder with your own data.

## :book: A Tiny Tutorial
There is **no easy way for beginners** without essential background knowledge.
To be efficient, the best way to understand this project is to start with the Jekyll&rsquo;s [docs][jekyll-doc] and Fomantic UI&rsquo;s [docs][fomantic-doc].

Before you start, you should have some basic understanding of the following:

- HTML
- CSS
- JavaScript
- jQuery
- YAML format
- Liquid (Template Engine)
- Ruby
- Linux Shell Script

### Quick Start

1. Install a full [Ruby development environment][jekyll-installation].

2. Install Jekyll and [bundler][jekyll-ruby-101-bundler] [gems][jekyll-ruby-101-gems].

```sh
gem install jekyll bundler
```

3. Clone the project from GitHub.

```sh
git clone https://github.com/chengmengerlai/navi.git
```

4. Change into the project directory.

```sh
cd navi
```

5. Install required gems in the `Gemfile` using Bundler.

```sh
bundle install
```

6. Build the site and make it available on a local server.

```sh
bundle exec jekyll serve
```

7. Now browse to [http://localhost:4000][localhost-4000].

> **Windows notes.** Use RubyInstaller's Ruby 3.3 *with MSYS2/DevKit* and install it into a
> path that has **no spaces** (`D:\Ruby33`, not `C:\Users\...\Local\Programs\Ruby33`):
> Bundler exports `RUBYOPT` without quoting, so a space in the prefix makes every
> `bundle exec` die with `ruby: invalid option -D`. `ridk install 3` adds the MINGW
> toolchain that `eventmachine`, `http_parser.rb`, `io-event`, `json`, `bigdecimal` and
> `racc` need to compile. The `tzinfo` / `tzinfo-data` lines in the [`Gemfile`](Gemfile) are
> there for the same platform: Windows has no IANA zoneinfo database, so Jekyll cannot
> resolve `timezone: Asia/Shanghai` without them (Linux, and therefore Vercel and GitHub
> Actions, ignores both).
> `html-proofer` 5 is the one thing that does not run here: its `ffi` dependency loads
> `libcurl`, which Windows does not ship. Build locally with `bundle exec jekyll build`
> and leave the link check to CI.

## :construction: Deployment

### GitHub Pages
The same site is also published at [navigation.euarne.com](https://navigation.euarne.com)
by [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which builds with the
[`_config.github.yml`](_config.github.yml) overlay:

```sh
bundle exec jekyll build --config _config.yml,_config.github.yml
```

The overlay keeps absolute URLs (canonical, hreflang, sitemap) on the primary Vercel
deployment and sets `analytics_dashboard: false`. GitHub Pages has no `/api/*`
serverless functions, so the mirror omits the `/analytics/` pages (root plus eight
languages), the menu and footer entries, the visitor badges and the footer counters;
[`_plugins/analytics_dashboard.rb`](_plugins/analytics_dashboard.rb) drops those pages
before the sitemap is generated. GA4 collection from [`_data/analytics.yml`](_data/analytics.yml)
still runs on both sites. The workflow runs on every push to `master` and can be started
manually from the Actions tab.

One-time setup:

1. Repository **Settings &rarr; Pages &rarr; Build and deployment &rarr; Source**:
   choose **GitHub Actions**.
2. On the same page, under **Custom domain**, enter `navigation.euarne.com`. Add a DNS
   `CNAME` record for `navigation` pointing to `chengmengerlai.github.io` (the user site
   domain, **not** `chengmengerlai.github.io/navi`).
3. After the DNS check passes, enable **Enforce HTTPS**.

The root `CNAME` file still says `navi.euarne.com`; Actions-based publishing ignores it
and takes the custom domain from the repository setting. Keep it in sync only if the
site ever goes back to branch-based publishing.

What the mirror does not have, because those are Vercel features: the `/zh-CN/*` 308
redirects in [`vercel.json`](vercel.json), the CSP response header, and the `/api/*`
functions with the in-site analytics dashboard that reads them. Sign-in also needs the
new origin added to the accounts provider: `https://accounts.euarne.com` resolves the
`next` origin from its own registry, which currently knows only `navi.euarne.com`.

### Manual Deployment
Jekyll generates your static site to the `_site` directory by default. You can transfer the contents of this directory to almost any hosting provider to get your site live.
[Here][jekyll-manual-deployment] are some manual ways of achieving this.

## :bar_chart: Visitor Analytics

Collection is done by **Google Analytics 4**; the public dashboard at
[`/analytics/`](analytics/index.html) reads its numbers through a same-origin
Serverless function:

```
browser ──> /api/analytics (api/analytics.js) ──> GA4 Data API
            /api/badge     (api/badge.js)         analyticsdata.googleapis.com
```

The service-account credentials only exist in the server environment &mdash; the
browser never sees them. All responses are cached with `s-maxage=300`, so the CDN
absorbs repeated views.

### 1. Collection

Configured in [`_data/analytics.yml`](_data/analytics.yml). Two integrations are
supported; when both are set, Google Tag Manager wins.

**Option A: direct GA4 (current).** The layout outputs `gtag.js` high in `<head>`
([`_includes/analytics.html`](_includes/analytics.html)); `gtag('config', ...)` sends
`page_view` automatically. The Measurement ID is the 「評估 ID」 in GA4 &rarr;
**Admin &rarr; Data Streams &rarr; (web stream)** (e.g. `G-Q5RQ6EYLE6`).

**Option B: Google Tag Manager.** The layout outputs the official GTM loader plus the
`<noscript>` fallback ([`_includes/analytics_body.html`](_includes/analytics_body.html)).
Add a GA4 Google tag with the **All Pages** trigger inside the container, then
**publish** it &mdash; unpublished changes never reach the site.

> **Do not enable both.** If GTM already loads a GA4 tag, also adding the direct
> `gtag.js` snippet double-counts page views.

### 2. Dashboard (GA4 Data API)

Set these environment variables where the site is hosted (Vercel &rarr; Project
&rarr; Settings &rarr; Environment Variables):

| Variable | Value |
| --- | --- |
| `GA4_PROPERTY_ID` | numeric property id, e.g. `123456789` (GA4 &rarr; Admin &rarr; Property Settings). **Not** the `G-...` measurement id and **not** the stream id |
| `GA4_SERVICE_ACCOUNT` | service-account JSON as one line, or |
| `GA4_SERVICE_ACCOUNT_B64` | the same JSON, base64-encoded (easier to paste) |

Setup:

1. Google Cloud Console &rarr; enable **Google Analytics Data API** &rarr; create a
   service account &rarr; add a JSON key.
2. GA4 &rarr; **Admin &rarr; Property access management** &rarr; add the service
   account e-mail as **Viewer**.
3. Add the variables above and redeploy.

Keep the JSON key out of the repository (`.gitignore` already covers the usual file
names). `GA4_SERVICE_ACCOUNT_B64` is easier to paste than the raw JSON, because the
latter contains newlines:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.json")) | Set-Clipboard
```

Before configuring the host you can verify the key locally (Node 18+):

```sh
GA4_PROPERTY_ID=123456789 node script/ga4-check.js path/to/key.json
```

It prints the service-account e-mail and today's `activeUsers`, and never echoes the
private key.

### 3. Hosting requirements

Vercel must see the repository root, so that it turns `api/*.js` into functions:

- **Root Directory** = repository root (default).
- **Output Directory** = `_site` (or whatever the Jekyll build emits).
- If the project currently deploys only a prebuilt `_site` folder, the functions are
  never detected &mdash; switch the project to the Git integration, or host `api/`
  separately (the endpoint contract is plain `(req, res)` Node).

[`_config.yml`](_config.yml) excludes `api/` and `lib/` from the Jekyll output, so the
server code is not published as static files.

To host the endpoint somewhere else (Cloudflare Worker, a VPS, ...), point
`analytics_api` at its absolute URL in [`_config.yml`](_config.yml):

```yaml
analytics_api: https://stats.example.com/api/analytics
```

It is emitted as `<meta name="analytics_api">` and used by both the dashboard and the
footer counters. The handlers answer with `Access-Control-Allow-Origin: *`, so
cross-origin reads work.

Setting `analytics_dashboard: false` (as the GitHub Pages overlay does) omits that meta
tag and the dashboard, visitor badges and footer counters; GA4 collection still runs.

### 4. Endpoints

| Endpoint | Returns |
| --- | --- |
| `/api/analytics?type=summary` | online / today / yesterday (visitors, sessions, views) |
| `/api/analytics?type=total` | cumulative page views |
| `/api/analytics?type=daily&days=90` | daily series (max 400) |
| `/api/analytics?type=hourly&days=7` | hour &times; day matrix (max 30) |
| `/api/analytics?type=countries&days=30` | per-country totals (max 400) |
| `/api/analytics?type=calendar&days=365` | daily page views (max 400) |
| `/api/badge?metric=today-visitors` | shields.io endpoint JSON |
| `/api/badge?metric=online` | shields.io endpoint JSON |

Run `node script/test-analytics.js` for an offline check of the handlers (fetch is
stubbed, no credentials needed).

### 5. Limits

- GA4 keeps **14 months** at most (2 months on the default retention &rarr; raise it
  in **Admin &rarr; Data settings &rarr; Data retention**); the calendar chart therefore
  shows at most the previous 365 days.
- 「当前在线」 is the count of active users in the last **30 minutes**.
- Free GA4 properties allow 25,000 Data API tokens per day; with the 5-minute cache the
  dashboard stays far below that.
- The old Universal Analytics property (`UA-100531691-1`) is dead (collection stopped
  2023-07-01) and its history cannot be imported into GA4.

## :globe_with_meridians: Languages

The site is built in nine languages, with a switcher in the header (dropdown), in the
fixed menu and in the mobile sidebar. All three show one row &mdash; globe, current
language, caret &mdash; and only list the languages once they are opened.

The default language owns the site root and every other language lives under its own
prefix, so `navi.euarne.com` **is** the Simplified Chinese site.

| Language | URL | `lang` |
| --- | --- | --- |
| 简体中文 | `/`, `/customize/`, `/analytics/`, `/account/` | `zh` |
| 繁體中文 | `/zh-TW/…` | `zh-TW` |
| English | `/en/…` | `en` |
| 日本語 | `/ja/…` | `ja` |
| 한국어 | `/ko/…` | `ko` |
| Français | `/fr/…` | `fr` |
| Deutsch | `/de/…` | `de` |
| Русский | `/ru/…` | `ru` |
| Ελληνικά | `/el/…` | `el` |

- [`_data/languages.yml`](_data/languages.yml) is the single source of truth: URL
  prefix, `<html lang>` value and the label shown in the switcher. Its order is the
  switcher order.
- [`_data/i18n.yml`](_data/i18n.yml) holds every UI string, keyed by language code
  (`nav`, `search`, `analytics`, `customize`, `account`, `footer`, `services`). The layout assigns
  `lang` from the page front matter and exposes the matching block as `t`
  (`{{ t.search.placeholder }}`). The same block is injected as `window.SITE_I18N`,
  and the `_data/languages.yml` entry as `window.SITE_LANG`, so JavaScript can read
  both.
- The default language sits at the root (`index.html`, `customize/index.html`,
  `analytics/index.html`, `account/index.html`); every other language repeats those four
  pages under `/<prefix>/`. They only differ in front matter (`lang`, `title`); the body
  comes from a shared include (`home_page.html`, `customize_page.html`,
  `analytics_page.html`, `account_page.html`).
- The old `/zh-CN/…` URLs are permanent redirects to the root, declared in
  [`vercel.json`](vercel.json): `/zh-CN` &rarr; `/` and `/zh-CN/:path*` &rarr; `/:path*`,
  answered with a 308 by the edge before any file is served. There is no redirect page
  any more &mdash; `/` is the real Chinese home, so a crawler gets a 200 with content
  instead of a JavaScript bounce (Google follows a JS redirect only after rendering, and
  Baidu barely renders at all). Vercel's `redirects` need no runtime, which is why this
  works although the site builds with the Ruby runtime; only *dynamic*, per-request
  routing (routing on `Accept-Language`, for instance) would need Edge Middleware, and
  that is rejected with `proxy_runtime_mismatch`.
- The language is **not** negotiated any more: `/` is Chinese for everybody, and the
  visitor picks another language in the switcher. `?debug=1` on any page prints
  `navigator.languages`, the `euarne_navi_language` cookie, the current page language and
  the build stamp; a value is required, a bare `?debug` and `?debug=0` do nothing. The
  cookie is still written by the switcher ([`common.js`](assets/js/common.js),
  `.language-link[data-lang]`) when a visitor picks a language, but nothing reads it to
  redirect.
- Local CSS/JS URLs carry `?v=<build>` ([`default.html`](_layouts/default.html)), so a
  deploy is picked up on the next page load instead of a stale cached script.
- The switcher strips the current prefix from `page.url` and appends the target one, so
  new pages translate themselves as long as they follow the folder convention.
- The sidebar copy ([`sidebar.html`](_includes/sidebar.html)) is collapsed: a `<details>`
  whose `<summary>` is the globe + current language + caret, with the same nine links
  inside. Native `<details>` keeps it working without JavaScript, `[open]` drives the
  caret flip and the list, and closing the sidebar resets it (`onHidden` in
  [`common.js`](assets/js/common.js)) so it never greets the next visit expanded. Its
  styles sit next to the dropdown's in [`common.css`](assets/css/common.css).
- The layout emits one `hreflang` alternate per language plus `x-default` &mdash; the
  Chinese home at `/`, the default language &mdash; unless the page sets
  `lang_switch: false` (`404.html`, `search/index.html`).

### Site names

- Three separate strings, on purpose: `site.title` in [`_config.yml`](_config.yml) is the
  canonical latin name, `t.site_title` in `_data/i18n.yml` is the same name per language
  (shown in the hero and the footer heading), and `site.alias_en` is the short label
  printed next to the logo in the masthead, the sidebar and the fixed menu.
- The browser tab is composed in [`_layouts/default.html`](_layouts/default.html), not by
  the plugin: the home page gets the tagline (`Euarne导航 | A Navigation Website of
  Euarne`), every other page gets the site name (`定制化 | Euarne Navigation`).
  `{% seo %}` runs with `title=false` because it would always append `site.title`
  (`Euarne导航 | Euarne Navigation`); it still emits `og:title`, `twitter:title`, the
  description and the JSON-LD block, and those keep using `page.title`. Home pages carry
  their own `title:` (`Euarne导航`, `Euarne導航`, `Euarne Navigation`) so neither the tab
  nor the language variants fall back to the wrong language.
- Menu labels: `t.nav` (fallback `_data/menu_items.yml`).
- Navigation links and categories carry a `names:` map in
  [`_data/links.yml`](_data/links.yml), keyed by language code; the base `name` is
  Simplified Chinese. Resolution is `names[lang]` &rarr; `names.en` &rarr; `name`, so
  brand names need no entry and every Chinese-only name always has an English/pinyin
  fallback. `zh-TW` entries are complete; `ja`, `ko` and `ru` cover the sites that have
  an established local name.
- Search engine names: `t.services[id]` in `_data/i18n.yml`, keyed by the id used in
  [`_data/search_services.yml`](_data/search_services.yml), falling back to `name`.
- Renaming an entry in `/customize/` replaces its built-in translations; editing only
  its URL keeps them.

Adding a language: add an entry to `_data/languages.yml`, a block to `_data/i18n.yml`,
copy the three page files into `/<prefix>/`, and optionally add `names:` entries to
`_data/links.yml`.

> **Jekyll scoping note:** a page body and its layout are rendered in two separate
> Liquid passes, so variables assigned in the layout (`t`, `lang`, `page_path`) are
> **not** visible inside the page body. That is why `home_page.html`,
> `customize_page.html` and `analytics_page.html` each re-run
> `{% include i18n.html %}` on their first line &mdash; keep that line when adding a
> page-level include that needs `t`.

## :bust_in_silhouette: Sign-in

A small sign-in module sits in the header, the fixed menu and the mobile sidebar.
`https://accounts.euarne.com` is the identity provider; navi owns its own signed-in
state and never stores a credential.

- **navi is the relying party.** The provider only answers "who is this browser right
  now" (`GET /api/session`, a cross-origin `fetch` with `credentials: "include"` and
  **no** custom headers, so no preflight is triggered). Everything else &mdash; whether
  the visitor counts as signed in, for how long, what is shown afterwards &mdash; is
  decided here.
- **State**: the `navi_account` cookie, host-only on `navi.euarne.com`
  (`Path=/; SameSite=Lax; Secure`), holding a display cache
  (`{id, name, avatar, authTime, mintedAt}`) and nothing else. It is **not** a
  credential: any script on this origin could forge it, and no backend trusts it. Its
  24-hour window is absolute and measured from `mintedAt` &mdash; refreshing the cached
  name/avatar never extends it, only an explicit sign-in does.
- **When it is written**: only after a round trip the visitor started here. The
  sign-in link leaves a timestamp in `localStorage` (`navi.account.pending`, 60 minutes,
  shared across tabs so middle-click still works); the assertion runs once per page
  load and the cookie is written only when both agree.
- **Silent check**: with a live cookie, one assertion runs per page load.
  `signedIn:false` clears the cookie; network errors, timeouts (3 s), 5xx, CORS
  failures and malformed payloads keep the current view, because a provider hiccup must
  never sign everybody out. An expired cookie is deleted on sight and never checked.
- **Provider contract** (endpoints in [`_data/accounts.yml`](_data/accounts.yml)): the
  login entry is `GET /euarne-signin/navi?next=<encodeURIComponent(pathname + search)>`,
  a top level navigation that the provider answers with a 303 back to this site. The
  assertion returns `{signedIn:false}` or
  `{signedIn:true, id, name, avatar, authTime}` with `Access-Control-Allow-Origin`
  pinned to this origin, `Access-Control-Allow-Credentials: true`, `Vary: Origin` and
  `Cache-Control: no-store`. `next` stays a path: the provider resolves the origin from
  its own registry.
- **The name is user-controlled text.** It is written with `textContent` only
  ([`assets/js/account.js`](assets/js/account.js)), never `innerHTML`. Control
  characters and bidi overrides are stripped, the string is capped at 64 graphemes, and
  ZWNJ/ZWJ are kept so Persian/Hindi and emoji sequences survive. The avatar URL must
  start with the provider origin; otherwise the entry shows the first letter instead.
- **CSP**: [`vercel.json`](vercel.json) sends the policy for the whole site. It must keep
  `connect-src https://accounts.euarne.com` (the assertion) **and**
  `img-src https://accounts.euarne.com` (the avatar) &mdash; dropping either makes the
  module fail in a way that looks like a broken image.
- **Opting a page out**: `account_switch: false` in the front matter (`404.html` and
  `search/index.html` use it, together with `lang_switch: false`). `?debug=1` prints the
  current state, with the name masked.
- **`/account/`**: one page per language (`/en/account/` … `/el/account/`) plus a root
  stub that negotiates the language like the other legacy paths. The state goes inside a
  bordered card (`assets/css/account.css`, `.account-card`) that sits in the page
  `ui container` &mdash; the same width and left edge as every other page's content, so
  the page does not read as a fragment floating in the middle. That stylesheet also
  repeats the masthead metrics every non-home page carries (`min-height: 300px`, the
  title's `margin-top: 1.5em`), which is what keeps the title at the same height as
  `/customize/` and `/analytics/`. Signed in it shows the avatar, the name and the
  `account.signed_in` status line; signed out it shows the guest icon, "you are not
  signed in" and the sign-in button. The name in the header links to it. Copy lives in
  `account.signed_out_title` / `account.signed_out_hint`.
- **Beta label and notice**: the masthead carries the same orange `account.beta` label
  `/customize/` uses, and the page opens with a `ui warning message` built from
  `account.notice` + `account.warnings` (an array, like `customize.warnings`). The copy
  says sign-in has no effect yet &mdash; every feature works signed out &mdash; and that
  linked-only features will be announced here, so the module never promises something it
  does not do. Remove the message and the label once the feature earns them.
- Tests: `node script/test-account.js`.

## :gear: Customization

`/customize/` (and its counterpart under every language prefix) lets visitors manage
the home page navigation links and search engines. Everything is stored client-side
&mdash; there is no backend.

- **Storage**: [`assets/js/navi-config.js`](assets/js/navi-config.js) keeps the whole
  configuration in `localStorage` (`euarne_navi_config_v1`, 5 MB). A cookie mirror
  (`euarne_navi_config`) is written when the payload fits in ~4 KB; a single cookie
  cannot hold the full default config, so localStorage is the source of truth. The
  legacy `euarne_navi_search_shortcuts` cookie is migrated on first load.
- **Model**: `{ version, updatedAt, sections: [{ categories: [{ name, name_en, names, links }] }], services }`.
  `names` is the optional translation map of a built-in entry. Defaults come from
  `window.NAVI_DEFAULTS`, which the layout serializes from `_data/links.yml` and
  `_data/search_services.yml` on the home and customize pages.
- **Import / export**: the same JSON is downloaded by 「导出 JSON」 and accepted by
  「导入 JSON」. Imports are validated &mdash; non-`http(s)` URLs are rejected, strings
  are length-capped, ids are slugified, and dropped entries are reported.
- **Rendering**: the home page is rendered server-side from the data files as a
  no-JS fallback; when a stored config exists, [`home.js`](assets/js/home.js)
  re-renders the links and the search engines from it before binding any handlers.
- **Link wall**: `_includes/home_page.html` emits one `section.navi-link-section` per
  entry in `_data/links.yml`, one `.navi-link-group` per category (the old grey
  `ui top attached label` box, now a plain `h2` styled the same way) and one
  `.navi-link-tile` per link (34px icon + name). Categories sit two per row on wide
  screens and one per row below 768px. `home.js` rebuilds exactly that markup
  from a stored config &mdash; change both together; `node script/test-home.js` guards
  the JS side.
- **Favicons**: the tile icon comes from one sprite, `images/favicons.webp`, mapped by
  host in `_data/favicons.yml` (`window.NAVI_FAVICONS` for the JS path) and positioned
  by the generated `assets/css/favicons.css`. Hosts without an icon render their first
  letter instead (`navi-tile-icon--letter`), so nothing breaks when a site is down.
  Every icon is trimmed of its transparent / uniform-colour margins and scaled so its
  long side nearly touches the cell &mdash; favicons arrive at 16-512px with random
  padding, so without that the tiles look randomly sized. All three artifacts are
  generated and committed &mdash; rebuild them with `python3 script/build-favicons.py`
  (needs Pillow, and network access) whenever links are added or removed; the site
  build itself needs neither. Downloads are cached in `script/.favicon-cache/`
  (gitignored) so only new hosts hit the network; add `--refresh` to re-fetch all of
  them. To pin a hand-made icon, drop it in `script/favicons-src/<host>.png` &mdash; it
  always wins (`cn.resellerclub.com` and `www.tmall.com` are pinned that way, the first
  from a supplied logo, the second because Google's cache hands out Taobao's icon for
  it). `style:` and `icon:` are still stored and normalised, but no longer affect links
  (they still drive the search-engine shortcuts).
- **Brand images**: `images/logo-white.svg` is the mark on every surface &mdash; the
  masthead, the mobile sidebar, the big logo above the search box, and the white
  `ui top fixed menu` that drops in once the masthead scrolls away. `images/logo-dark.svg`
  is the same artwork with darker fills: still declared as `logo_dark` in `_config.yml`
  and still copied by the build, but no template renders it, so it is a spare for a
  future light bar or theme rather than part of the design. The two are deliberately
  different files, so replace them together. `logo.png` is referenced only by `logo:` in `_config.yml`, which
  `jekyll-seo-tag` turns into the JSON-LD publisher logo; the `image:` key next to it does
  nothing (the plugin only reads a page-level `image`), so the site has no `og:image`.
  There are no JPEG copies of the mark &mdash; the build serves the SVG and the PNG as they
  are. `node script/test-assets.js` guards the three marks and the masthead picture pool.
- **Random background**: the switch in the top-right corner of the masthead (with the
  `?` disclosure) puts a Wallhaven wallpaper behind the hero. Without it the hero keeps
  the local picture that [`common.js`](assets/js/common.js) has always picked
  (`images/backgrounds/N.jpg` via a `bgN` class); while the switch is on,
  [`background.css`](assets/css/background.css) overrides that layer &mdash; it must stay
  linked *after* `masthead.css`, because both rules have the same specificity. The local
  pool is `images/backgrounds/1-16.jpg`: one `bgN` rule per file in `masthead.css` and a
  matching range in `common.js`, so add a picture to both places or neither. The pool is
  baked at build time into `_data/backgrounds.yml` by
  `python3 script/build-backgrounds.py`: SFW only, >=1920x1080, 16:9, each under 900 KB,
  in four commented groups (100 landscape photographs, 40 anime girls, 40 anime "moe",
  20 anime scenery) whose comments record the keyword and the query that produced them.
  Candidates are kept only if their thumbnail is neither too bright (it would eat the
  white masthead text) nor too saturated. The pictures are shown sharp &mdash; only the
  scrim above them is softened. The list is baked because Wallhaven's JSON API sends no CORS
  header, so a browser can never read the search results itself. The picture itself is
  hotlinked straight from `w.wallhaven.cc` (the CDN allows it and caches for 30 days), so
  no visitor request ever touches this site or a serverless function. Nothing is requested
  at all until the switch is flipped. State lives in `localStorage` under
  `euarne_navi_background` &mdash; deliberately *not* in the exported config, which must
  not freeze a random picture. A picture never rotates on its own: it is only drawn when
  nothing is stored yet (first use, cleared site data, or the stored URL turned out to be
  dead), it survives switching the feature off, and only the refresh button replaces it
  &mdash; once a minute at most. The markup is in [`_includes/header.html`](_includes/header.html),
  the behaviour in [`assets/js/background.js`](assets/js/background.js) (guarded by
  `node script/test-background.js`). `vercel.json` must keep `https://w.wallhaven.cc` in
  `img-src`.

Adding a field: extend `normalize()` in `navi-config.js`, then use it in `home.js` /
`customize.js`. Bump `VERSION` if the shape changes incompatibly.

## :hearts: Share the Love
I&rsquo;ve put a lot of time and effort into making **Euarne Navigation** awesome.
If you love it, feel free to give it a star on GitHub.

## :rocket: Powered by
- [Fomantic UI][fomantic]
- [jQuery][jquery]
- [Shields.io][shields]
- [Day.js][day]
- [JavaScript Cookie][js-cookie]
- [url.js][js-url]
- [Hitokoto][hitokoto]
- [Google Analytics][ga4]
- [Jekyll][jekyll]
- [Let&rsquo;s Encrypt][letsencrypt]
- [Vercel][vercel]

## :copyright: License
[BSD 3-Clause License][license]

[travis-ci]: https://app.euarne.com/chengmengerlai/navi "Travis CI"
[website]: https://navi.euarne.com/ "Website"
[license]: https://github.com/chengmengerlai/navi/blob/master/LICENSE "License"
[commit]: https://github.com/chengmengerlai/navi/commits/master "Last Commit"

[fomantic]: https://fomantic-ui.com/ "Fomantic UI"
[fomantic-doc]: https://fomantic-ui.com/introduction/getting-started.html "Fomantic UI Docs"
[jquery]: https://jquery.com/ "jQuery"
[shields]: https://shields.io/ "Shields.io"
[day]: https://github.com/iamkun/dayjs "Day.js"
[js-cookie]: https://github.com/js-cookie/js-cookie "JavaScript Cookie"
[js-url]: https://github.com/websanova/js-url "url.js"
[hitokoto]: https://hitokoto.cn/api "Hitokoto"
[ga4]: https://analytics.google.com/ "Google Analytics 4"
[jekyll]: https://jekyllrb.com/ "Jekyll"
[jekyll-doc]: https://jekyllrb.com/docs/home/ "Jekyll Docs"
[jekyll-installation]: https://jekyllrb.com/docs/installation/ "Jekyll Installation"
[jekyll-gihub-pages]: https://jekyllrb.com/docs/github-pages/ "Jekyll GitHub Pages"
[jekyll-manual-deployment]: https://jekyllrb.com/docs/deployment/manual/ "Jekyll Manual Deployment"
[jekyll-ruby-101-gems]: https://jekyllrb.com/docs/ruby-101/#gems "Jekyll Ruby 101 Gems"
[jekyll-ruby-101-bundler]: https://jekyllrb.com/docs/ruby-101/#bundler "Jekyll Ruby 101 Bundler"
[localhost-4000]: http://localhost:4000 "Local Host (Port: 4000)"
[github-pages]: https://pages.github.com/ "GitHub Pages"
[letsencrypt]: https://letsencrypt.org/ "Let&rsquo;s Encrypt"
[vercel]: https://www.vercel.com/ "Vercel"

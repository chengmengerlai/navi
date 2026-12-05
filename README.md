[![Build Status](https://app.travis-ci.com/chengmengerlai/navi.svg)][travis-ci]
[![Website](https://img.shields.io/website-up-down-green-red/https/navi.euarne.com.svg)][website]
[![License](https://img.shields.io/github/license/chengmengerlai/navi.svg)][license]
[![Last Commit](https://img.shields.io/github/last-commit/chengmengerlai/navi.svg)][commit]

# Euarne-Navi
A Light-Weight and Configurable Navigation [Website][website] Framework

## :triangular_ruler: Design Philosophy
This project is a [Jekyll][jekyll]-powered website, which is built based on [Fomantic UI][fomantic] web framework, and deployed **previously** using [GitHub Pages][github-pages] (while currently running on a [Vercel][vercel]).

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

## :construction: Deployment

### GitHub Pages (Recommended)
Sites on GitHub Pages are powered by Jekyll behind the scenes, so if you&rsquo;re looking for a zero-hassle, zero-cost solution, GitHub Pages are a great way to [host your Jekyll-powered website for free][jekyll-gihub-pages].

### Manual Deployment
Jekyll generates your static site to the `_site` directory by default. You can transfer the contents of this directory to almost any hosting provider to get your site live.
[Here][jekyll-manual-deployment] are some manual ways of achieving this.

## :bar_chart: Visitor Analytics

Visitor analytics is **collection-only**: the site emits the tracking snippet and
renders nothing &mdash; no counters, charts, or live-visitor badges. All reports are
read in the [GA4 dashboard][ga4].

Two integrations are supported, configured in [`_data/analytics.yml`](_data/analytics.yml).
When both are set, Google Tag Manager wins.

### Option A: direct GA4 (current)

```yaml
google:
  measurement_id: "G-Q5RQ6EYLE6"
  gtm_container_id: ""
```

The layout outputs `gtag.js` high in `<head>`
([`_includes/analytics.html`](_includes/analytics.html)). `gtag('config', ...)` sends
`page_view` automatically, so there is nothing else to configure. The Measurement ID
is the 「評估 ID」 shown in GA4 &rarr; **Admin &rarr; Data Streams &rarr; (web stream)**.

### Option B: Google Tag Manager

```yaml
google:
  gtm_container_id: "GTM-NMNHG33W"
  measurement_id: ""
```

The layout outputs the official GTM loader as high as possible in `<head>`
([`_includes/analytics.html`](_includes/analytics.html)) plus the `<noscript>`
fallback right after `<body>` ([`_includes/analytics_body.html`](_includes/analytics_body.html)).
Page views are produced by the tags inside the container, so:

1. Make sure a GA4 **Google tag** (its Measurement ID is `G-...`) exists in the
   container with the **All Pages** trigger.
2. **Publish** the container version &mdash; unpublished changes never reach the site.
3. Verify with Tag Assistant (Preview mode), then check GA4's Realtime report.

Once either ID is filled in, no code change is needed. With both empty, the build
emits no tracking script at all.

> **Do not enable both.** If GTM already loads a GA4 tag, also adding the direct
> `gtag.js` snippet double-counts page views.
>
> **Why not show the numbers on the site?** The previously used self-hosted Matomo
> exposed a read-only API that a browser could call. GA4's Data API requires OAuth or
> service-account credentials instead, and those cannot live in a static site. If
> on-site numbers are needed again, add a server-side proxy (e.g. a Vercel Serverless
> Function) that holds the credentials.
>
> The old Universal Analytics property (`UA-100531691-1`) is dead: UA stopped
> collecting data on 2023-07-01, and its historical data cannot be imported into GA4.

## :hearts: Share the Love
I&rsquo;ve put a lot of time and effort into making **Euarne-Navi** awesome.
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

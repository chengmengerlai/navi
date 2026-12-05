// Vercel Edge Middleware: pick the language for the paths that predate the
// language prefixes ("/", "/customize/", "/analytics/").
//
// The decision is made on the server from, in order:
//   1. the "euarne_navi_lang" cookie (set by every page, see assets/js/common.js);
//   2. the Accept-Language header sent by the browser;
//   3. English.
//
// Any other request is left untouched. When this file is not used by the host
// (e.g. GitHub Pages), the static pages rendered by
// _includes/language_redirect.html do the same thing in the browser.

const PREFIXES = {
    zh: '/zh-CN',
    'zh-cn': '/zh-CN',
    'zh-hans': '/zh-CN',
    'zh-sg': '/zh-CN',
    'zh-tw': '/zh-TW',
    'zh-hant': '/zh-TW',
    'zh-hk': '/zh-TW',
    'zh-mo': '/zh-TW',
    en: '/en',
    ja: '/ja',
    ko: '/ko',
    fr: '/fr',
    de: '/de',
    ru: '/ru',
    el: '/el',
};

const FALLBACK = '/en';
const PATHS = new Set(['/', '/customize/', '/analytics/']);

export const config = {
    matcher: ['/', '/customize/', '/analytics/'],
};

// "zh-Hant", "zh-TW", "zh-HK" and "zh-MO" are Traditional Chinese; every other
// zh tag is Simplified.
export function resolveTag(tag) {
    const value = String(tag || '').toLowerCase();
    if (!value || value === '*') return '';
    if (value.indexOf('zh') === 0) {
        return /hant|tw|hk|mo/.test(value) ? PREFIXES['zh-tw'] : PREFIXES.zh;
    }
    return PREFIXES[value] || PREFIXES[value.split('-')[0]] || '';
}

export function readLanguageCookie(header) {
    const parts = String(header || '').split(';');
    for (const part of parts) {
        const entry = part.trim();
        if (entry.indexOf('euarne_navi_lang=') === 0) {
            try {
                return decodeURIComponent(entry.slice('euarne_navi_lang='.length));
            } catch (error) {
                return '';
            }
        }
    }
    return '';
}

export function parseAcceptLanguage(header) {
    return String(header || '')
        .split(',')
        .map((part) => {
            const bits = part.trim().split(';');
            let quality = 1;
            for (let i = 1; i < bits.length; i++) {
                const pair = bits[i].trim();
                if (pair.indexOf('q=') === 0) quality = parseFloat(pair.slice(2)) || 0;
            }
            return { tag: bits[0].trim().toLowerCase(), quality };
        })
        .filter((item) => item.tag && item.quality > 0)
        .sort((a, b) => b.quality - a.quality)
        .map((item) => item.tag);
}

export function pickLanguage(cookieHeader, acceptLanguage) {
    const fromCookie = resolveTag(readLanguageCookie(cookieHeader));
    if (fromCookie) return fromCookie;

    for (const tag of parseAcceptLanguage(acceptLanguage)) {
        const match = resolveTag(tag);
        if (match) return match;
    }
    return FALLBACK;
}

export default function middleware(request) {
    try {
        const url = new URL(request.url);
        if (!PATHS.has(url.pathname)) return;
        // ?lang= and ?debug are handled by the static page, keep them reachable
        if (url.searchParams.has('lang') || url.searchParams.has('debug')) return;

        const language = pickLanguage(
            request.headers.get('cookie') || '',
            request.headers.get('accept-language') || ''
        );
        const destination = new URL(language + url.pathname + url.search, url);
        return Response.redirect(destination, 307);
    } catch (error) {
        // never break the site: let the static redirect page handle it
        return;
    }
}

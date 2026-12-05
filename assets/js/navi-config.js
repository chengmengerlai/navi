// navi-config.js — client-side configuration for the navigation links and search
// engines. Pure logic (no DOM rendering), so it can also run under Node for tests.
//
// Storage: localStorage is the source of truth (5 MB); a cookie mirror is written
// when the serialized config is small enough (a single cookie is limited to ~4 KB,
// and the full default config is far bigger than that).
//
// Schema (v1):
//   {
//     version: 1,
//     updatedAt: "...",
//     sections: [ { categories: [ { name, name_en, names, links: [ { name, name_en, names, url, icon, style, show } ] } ] } ],
//     services: [ { id, name, name_en, url, icon, style, show, transcode } ]
//   }
//
// "names" is an optional map of localized labels ({"en": "...", "zh-TW": "..."})
// used for the built-in entries; user-edited entries simply drop it.

(function (root, factory) {
    var api = factory(root);
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.NaviConfig = api;
    }
}(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    var VERSION = 1;
    var STORAGE_KEY = 'euarne_navi_config_v1';
    var COOKIE_KEY = 'euarne_navi_config';
    var LEGACY_SHORTCUT_COOKIE = 'euarne_navi_search_shortcuts';
    var COOKIE_LIMIT = 3800;

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function str(value, max) {
        if (typeof value !== 'string') return '';
        return value.trim().slice(0, max);
    }

    function sanitizeUrl(value) {
        var url = str(value, 2048);
        if (!/^https?:\/\//i.test(url)) return '';
        return url;
    }

    function sanitizeId(value) {
        return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
    }

    function sanitizeTranscode(value) {
        if (!value || typeof value !== 'object') return null;
        var from = str(value.from, 40);
        var to = str(value.to, 40);
        return from ? { from: from, to: to } : null;
    }

    // Localized display names, keyed by language code ("en", "zh-TW", "ja", ...).
    // Only the codes used by _data/languages.yml are accepted.
    var NAME_LANGS = ['zh-TW', 'en', 'ja', 'ko', 'fr', 'de', 'ru', 'el'];

    function sanitizeNames(value) {
        if (!value || typeof value !== 'object') return null;
        var out = {};
        var used = 0;
        NAME_LANGS.forEach(function (code) {
            var text = str(value[code], 60);
            if (text) {
                out[code] = text;
                used++;
            }
        });
        return used ? out : null;
    }

    function getStore() {
        try {
            var store = root.localStorage;
            var probe = '__navi_probe__';
            store.setItem(probe, '1');
            store.removeItem(probe);
            return store;
        } catch (error) {
            return null;
        }
    }

    function storageAvailable() {
        return Boolean(getStore());
    }

    function readCookie(name) {
        if (typeof document === 'undefined' || !document.cookie) return null;
        var match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
        if (!match) return null;
        try {
            return decodeURIComponent(match[1]);
        } catch (error) {
            return null;
        }
    }

    function writeCookie(text) {
        if (typeof document === 'undefined') return;
        try {
            var encoded = encodeURIComponent(text);
            if (encoded.length > COOKIE_LIMIT) {
                document.cookie = COOKIE_KEY + '=; Max-Age=0; path=/';
                return;
            }
            document.cookie = COOKIE_KEY + '=' + encoded + '; Max-Age=31536000; path=/; SameSite=Lax';
        } catch (error) {
            /* cookies are a best-effort mirror only */
        }
    }

    function removeCookie(name) {
        if (typeof document === 'undefined') return;
        document.cookie = name + '=; Max-Age=0; path=/';
        document.cookie = name + '=; Max-Age=0; path=/; domain=navi.euarne.com';
    }

    function normalize(raw) {
        if (!raw || typeof raw !== 'object') throw new Error('invalid_config');
        var version = Number(raw.version || VERSION);
        if (version > VERSION) throw new Error('unsupported_version');

        var dropped = 0;
        var config = {
            version: VERSION,
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
            sections: [],
            services: [],
        };

        (Array.isArray(raw.sections) ? raw.sections : []).forEach(function (section) {
            var out = { categories: [] };
            ((section && Array.isArray(section.categories)) ? section.categories : []).forEach(function (category) {
                if (!category || typeof category !== 'object') {
                    dropped++;
                    return;
                }
                var links = [];
                (Array.isArray(category.links) ? category.links : []).forEach(function (link) {
                    if (!link || typeof link !== 'object') {
                        dropped++;
                        return;
                    }
                    var url = sanitizeUrl(link.url);
                    if (!url) {
                        dropped++;
                        return;
                    }
                    links.push({
                        name: str(link.name, 60),
                        name_en: str(link.name_en, 60),
                        names: sanitizeNames(link.names),
                        url: url,
                        icon: str(link.icon, 60),
                        style: str(link.style, 60) || 'basic',
                        show: link.show !== false,
                    });
                });
                out.categories.push({
                    name: str(category.name, 60),
                    name_en: str(category.name_en, 60),
                    names: sanitizeNames(category.names),
                    links: links,
                });
            });
            config.sections.push(out);
        });

        (Array.isArray(raw.services) ? raw.services : []).forEach(function (service) {
            if (!service || typeof service !== 'object') {
                dropped++;
                return;
            }
            var url = sanitizeUrl(service.url);
            if (!url) {
                dropped++;
                return;
            }
            var id = sanitizeId(service.id) || ('custom-' + Date.now().toString(36) + '-' + config.services.length);
            config.services.push({
                id: id,
                name: str(service.name, 60),
                name_en: str(service.name_en, 60),
                url: url,
                icon: str(service.icon, 60),
                style: str(service.style, 60) || 'black',
                show: service.show !== false,
                transcode: sanitizeTranscode(service.transcode),
            });
        });

        return { config: config, dropped: dropped };
    }

    function defaults() {
        var source = root.NAVI_DEFAULTS;
        if (!source || typeof source !== 'object') {
            return { version: VERSION, updatedAt: new Date().toISOString(), sections: [], services: [] };
        }
        var names = source.serviceNames || {};
        var draft = { version: VERSION, sections: [], services: [] };

        (Array.isArray(source.links) ? source.links : []).forEach(function (section) {
            var out = { categories: [] };
            ((section && Array.isArray(section.categories)) ? section.categories : []).forEach(function (category) {
                out.categories.push({
                    name: category.name || '',
                    name_en: category.name_en || '',
                    names: category.names || null,
                    links: (Array.isArray(category.links) ? category.links : []).map(function (link) {
                        return {
                            name: link.name || '',
                            name_en: link.name_en || '',
                            names: link.names || null,
                            url: link.url || '',
                            icon: link.icon || '',
                            style: link.style || 'basic',
                            show: true,
                        };
                    }),
                });
            });
            draft.sections.push(out);
        });

        (Array.isArray(source.services) ? source.services : []).forEach(function (service) {
            draft.services.push({
                id: service.id,
                name: service.name || '',
                name_en: names[service.id] || service.name_en || '',
                url: service.url || '',
                icon: (service.shortcut && service.shortcut.icon) || '',
                style: (service.shortcut && service.shortcut.style) || 'black',
                show: Boolean(service.shortcut && service.shortcut.show),
                transcode: service.transcode || null,
            });
        });

        return normalize(draft).config;
    }

    function readStored() {
        var store = getStore();
        if (!store) return null;
        try {
            var text = store.getItem(STORAGE_KEY);
            if (!text) return null;
            return normalize(JSON.parse(text)).config;
        } catch (error) {
            return null;
        }
    }

    function readMirror() {
        var text = readCookie(COOKIE_KEY);
        if (!text) return null;
        try {
            return normalize(JSON.parse(text)).config;
        } catch (error) {
            return null;
        }
    }

    function migrateLegacy() {
        var text = readCookie(LEGACY_SHORTCUT_COOKIE);
        if (!text) return null;
        var legacy;
        try {
            legacy = JSON.parse(text);
        } catch (error) {
            return null;
        }
        if (!legacy || typeof legacy !== 'object') return null;
        var config = defaults();
        var touched = false;
        config.services.forEach(function (service) {
            if (typeof legacy[service.id] === 'boolean') {
                service.show = legacy[service.id];
                touched = true;
            }
        });
        if (touched) save(config);
        removeCookie(LEGACY_SHORTCUT_COOKIE);
        return config;
    }

    function load() {
        return readStored() || readMirror() || migrateLegacy();
    }

    function save(config) {
        var normalized = normalize(config).config;
        normalized.updatedAt = new Date().toISOString();
        var text = JSON.stringify(normalized);
        var store = getStore();
        if (store) {
            try {
                store.setItem(STORAGE_KEY, text);
            } catch (error) {
                /* quota exceeded: keep the cookie mirror below */
            }
        }
        writeCookie(text);
        return normalized;
    }

    function clear() {
        var store = getStore();
        if (store) {
            try {
                store.removeItem(STORAGE_KEY);
            } catch (error) {
                /* ignore */
            }
        }
        removeCookie(COOKIE_KEY);
    }

    function toJson(config) {
        return JSON.stringify({
            version: VERSION,
            exportedAt: new Date().toISOString(),
            sections: config.sections,
            services: config.services,
        }, null, 2);
    }

    function fromJson(text) {
        var raw = JSON.parse(text);
        return normalize(raw);
    }

    return {
        VERSION: VERSION,
        STORAGE_KEY: STORAGE_KEY,
        COOKIE_KEY: COOKIE_KEY,
        defaults: defaults,
        load: load,
        save: save,
        clear: clear,
        toJson: toJson,
        fromJson: fromJson,
        normalize: normalize,
        sanitizeUrl: sanitizeUrl,
        storageAvailable: storageAvailable,
        clone: clone,
    };
}));

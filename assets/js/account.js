// Sign-in state for navi.
//
// accounts.euarne.com is the identity provider: it answers "who is this
// browser right now". navi decides everything else - whether the visitor
// counts as signed in, for how long, and what the header shows. That state
// lives in navi's own `navi_account` cookie, which is NOT a credential: it is
// a display cache that any script on this origin could forge, and no backend
// may trust it. Authorization never depends on it.
//
// Contract with the provider (see README "Sign-in"):
//   - login entry is a top level navigation to <provider><login_path>?next=...
//     where `next` is encodeURIComponent(pathname + search);
//   - the assertion is a simple GET with credentials: "include" and no custom
//     headers (anything else would trigger a preflight the provider refuses);
//   - the answer is {signedIn:false} or {signedIn:true, id, name, avatar,
//     authTime}. `name` is user controlled text: it is only ever written with
//     textContent, never as HTML.
(function (root, factory) {
    var api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.NaviAccount = api;
    if (api && root.document && !root.NAVI_ACCOUNT_NO_BOOT) api.boot();
}(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    var COOKIE = 'navi_account';
    var PENDING_KEY = 'navi.account.pending';
    var DAY = 24 * 60 * 60 * 1000;
    var PENDING_TTL = 60 * 60 * 1000;
    var TIMEOUT = 3000;
    var NAME_LIMIT = 64;

    // Characters that must never reach a text node: C0/C1 controls, bidi
    // overrides and isolates, zero-width and BOM markers. U+200C (ZWNJ) and
    // U+200D (ZWJ) are kept on purpose: they are part of Persian/Hindi
    // orthography and of emoji sequences.
    var UNSAFE = /[\u0000-\u001F\u007F-\u009F\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\u2060\uFEFF]/g;

    var PALETTE = ['#2185d0', '#21ba45', '#6435c9', '#e03997', '#f2711c', '#00b5ad'];

    function config() {
        return root.NAVI_ACCOUNT || {};
    }

    /* ---------------------------------------------------------------- text */

    function graphemes(value) {
        var text = String(value === undefined || value === null ? '' : value);
        try {
            if (typeof Intl !== 'undefined' && Intl.Segmenter) {
                var parts = [];
                new Intl.Segmenter().segment(text).forEach(function (part) {
                    parts.push(part.segment);
                });
                return parts;
            }
        } catch (error) {
            /* fall through to code points */
        }
        return Array.from ? Array.from(text) : text.split('');
    }

    function sanitizeName(value) {
        var text = typeof value === 'string' ? value.replace(UNSAFE, '').trim() : '';
        if (!text) return '';
        var parts = graphemes(text);
        if (parts.length > NAME_LIMIT) text = parts.slice(0, NAME_LIMIT).join('');
        return text;
    }

    // The avatar may only point at the provider itself, over https. Anything
    // else (other hosts, data:, javascript:) is dropped and the caller falls
    // back to the initial letter.
    function sanitizeAvatar(value) {
        var text = typeof value === 'string' ? value : '';
        var base = config().avatar;
        if (!text || !base || typeof base !== 'string') return '';
        if (base.charAt(base.length - 1) !== '/') base += '/';
        if (text.indexOf(base) !== 0) return '';
        if (!/^https:\/\/[^\s"'<>\\]+$/.test(text)) return '';
        return text;
    }

    function mask(value) {
        var parts = graphemes(sanitizeName(value));
        if (!parts.length) return '(empty)';
        if (parts.length === 1) return parts[0] + '*';
        return parts[0] + '***' + parts[parts.length - 1];
    }

    /* --------------------------------------------------------------- state */

    function parseState(raw) {
        if (!raw) return null;
        var text;
        try {
            text = decodeURIComponent(raw);
        } catch (error) {
            return null;
        }
        var data;
        try {
            data = JSON.parse(text);
        } catch (error) {
            return null;
        }
        if (!data || typeof data !== 'object') return null;
        if (typeof data.id !== 'string' || !data.id) return null;
        if (typeof data.mintedAt !== 'number' || !isFinite(data.mintedAt)) return null;
        return {
            id: data.id,
            name: sanitizeName(data.name),
            avatar: sanitizeAvatar(data.avatar),
            authTime: typeof data.authTime === 'number' && isFinite(data.authTime) ? data.authTime : 0,
            mintedAt: data.mintedAt
        };
    }

    function isExpired(state, now) {
        return !state || !(state.mintedAt + DAY > now);
    }

    // Absolute window: always measured from mintedAt, never from "now", so
    // refreshing the display fields cannot slide the expiry.
    function maxAgeFor(state, now) {
        return (state.mintedAt + DAY - now) / 1000;
    }

    function writeCookie(name, value, maxAge) {
        try {
            root.document.cookie = name + '=' + value
                + '; Path=/; Max-Age=' + maxAge + '; SameSite=Lax'
                + (root.location && root.location.protocol === 'https:' ? '; Secure' : '');
        } catch (error) {
            /* cookies are a convenience here; never break the page over them */
        }
    }

    function readCookie(name) {
        var jar;
        try {
            jar = root.document.cookie || '';
        } catch (error) {
            return '';
        }
        var parts = jar.split(';');
        for (var index = 0; index < parts.length; index++) {
            var pair = parts[index].replace(/^\s+/, '');
            var cut = pair.indexOf('=');
            if (cut > 0 && pair.slice(0, cut) === name) return pair.slice(cut + 1);
        }
        return '';
    }

    function readState(now) {
        var raw = readCookie(COOKIE);
        if (!raw) return null;
        var state = parseState(raw);
        // An expired (or unreadable) cookie is removed on sight: leaving it in
        // place would keep triggering the assertion on every load.
        if (!state || isExpired(state, now)) {
            clearState();
            return null;
        }
        return state;
    }

    function writeState(state, now) {
        var seconds = Math.floor(maxAgeFor(state, now));
        if (!(seconds > 0)) {
            clearState();
            return false;
        }
        writeCookie(COOKIE, encodeURIComponent(JSON.stringify(state)), seconds);
        return true;
    }

    function clearState() {
        writeCookie(COOKIE, '', 0);
    }

    function readPending(now) {
        try {
            var raw = root.localStorage.getItem(PENDING_KEY);
            if (!raw) return false;
            var stamp = parseInt(raw, 10);
            if (!stamp || !isFinite(stamp) || now - stamp > PENDING_TTL || stamp - now > PENDING_TTL) {
                root.localStorage.removeItem(PENDING_KEY);
                return false;
            }
            return true;
        } catch (error) {
            return false;
        }
    }

    function markPending() {
        try {
            root.localStorage.setItem(PENDING_KEY, String(Date.now()));
        } catch (error) {
            /* blocked storage just means the next page shows the signed-out view */
        }
    }

    function clearPending() {
        try {
            root.localStorage.removeItem(PENDING_KEY);
        } catch (error) {
            /* ignore */
        }
    }

    /* ------------------------------------------------------------ provider */

    function loginPath() {
        var path = (root.location && root.location.pathname) || '/';
        var search = (root.location && root.location.search) || '';
        return path + search;
    }

    function loginUrl() {
        var base = config().login;
        if (!base) return '';
        return base + '?next=' + encodeURIComponent(loginPath());
    }

    function normalize(data) {
        if (!data || typeof data !== 'object') return null;
        if (data.signedIn === false) return false;
        if (data.signedIn !== true) return null;
        var id = typeof data.id === 'string' ? data.id.trim() : '';
        if (!id) return null;
        return {
            id: id,
            name: sanitizeName(data.name),
            avatar: sanitizeAvatar(data.avatar),
            authTime: typeof data.authTime === 'number' && isFinite(data.authTime) ? data.authTime : 0
        };
    }

    function assertSession() {
        var api = config().api;
        if (!api || typeof root.fetch !== 'function') return Promise.resolve(null);
        return new Promise(function (resolve) {
            var settled = false;
            var controller = null;
            var timer = null;

            function done(value) {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                resolve(value);
            }

            timer = setTimeout(function () {
                done(null);
                if (controller) {
                    try {
                        controller.abort();
                    } catch (error) {
                        /* ignore */
                    }
                }
            }, TIMEOUT);

            // Simple GET: no custom headers, no Content-Type. Adding either
            // would trigger an OPTIONS preflight, which the provider does not
            // implement on purpose.
            var options = { credentials: 'include' };
            if (typeof AbortController === 'function') {
                controller = new AbortController();
                options.signal = controller.signal;
            }
            root.fetch(api, options).then(function (response) {
                if (!response.ok) throw new Error('http ' + response.status);
                return response.json();
            }).then(function (data) {
                done(normalize(data));
            })['catch'](function () {
                // Network, CORS, 5xx, timeout or malformed payload: keep what is
                // on screen. Only an explicit signedIn:false signs the visitor out.
                done(null);
            });
        });
    }

    /* -------------------------------------------------------------- policy */

    // Pure decision table; `result` is false (signed out), an object (signed
    // in) or null (transport failure / malformed payload).
    function plan(input) {
        var result = input.result;
        if (result === false) return { action: 'clear' };
        if (!result) return { action: 'keep' };
        if (input.pending || !input.state) {
            return {
                action: 'mint',
                state: {
                    id: result.id,
                    name: result.name,
                    avatar: result.avatar,
                    authTime: result.authTime,
                    mintedAt: input.now
                }
            };
        }
        return {
            action: 'refresh',
            state: {
                id: result.id,
                name: result.name,
                avatar: result.avatar,
                authTime: result.authTime,
                mintedAt: input.state.mintedAt
            }
        };
    }

    /* ---------------------------------------------------------------- view */

    function signedInLabel() {
        var strings = root.SITE_I18N && root.SITE_I18N.account;
        return (strings && strings.signed_in) || '';
    }

    function colorFor(id) {
        var hash = 0;
        var text = String(id || '');
        for (var index = 0; index < text.length; index++) {
            hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
        }
        return PALETTE[hash % PALETTE.length];
    }

    function initialNode(state) {
        var node = root.document.createElement('span');
        node.className = 'account-initial';
        var parts = graphemes(state.name || signedInLabel() || '?');
        node.textContent = String(parts[0] || '?').toUpperCase();
        node.style.backgroundColor = colorFor(state.id);
        return node;
    }

    function paintFace(face, state) {
        while (face.firstChild) face.removeChild(face.firstChild);
        if (!state) return;
        if (!state.avatar) {
            face.appendChild(initialNode(state));
            return;
        }
        var image = root.document.createElement('img');
        image.className = 'account-avatar';
        image.alt = '';
        image.width = 22;
        image.height = 22;
        image.referrerPolicy = 'no-referrer';
        image.onerror = function () {
            while (face.firstChild) face.removeChild(face.firstChild);
            face.appendChild(initialNode(state));
        };
        image.src = state.avatar;
        face.appendChild(image);
    }

    function paint(node, state) {
        node.setAttribute('data-account-state', state ? 'in' : 'out');

        var labels = node.querySelectorAll('.account-name');
        for (var index = 0; index < labels.length; index++) {
            // textContent only: `name` is arbitrary user input.
            labels[index].textContent = state ? (state.name || signedInLabel()) : '';
        }

        var faces = node.querySelectorAll('.account-face');
        for (var face = 0; face < faces.length; face++) {
            paintFace(faces[face], state);
        }

        var login = node.querySelector('.account-login');
        if (login) login.hidden = !!state;
        var user = node.querySelector('.account-user');
        if (user) user.hidden = !state;
        var out = node.querySelector('.account-out');
        if (out) out.hidden = !!state;
        var logout = node.querySelector('.account-logout');
        if (logout) logout.hidden = !state;
    }

    function render(state) {
        if (!root.document || !root.document.querySelectorAll) return;
        var nodes = root.document.querySelectorAll('.account-entry');
        for (var index = 0; index < nodes.length; index++) paint(nodes[index], state);
    }

    function debug(state) {
        if (!root.document || !root.document.querySelectorAll) return;
        var panel = root.document.querySelector('pre[data-navi-debug]');
        if (!panel) return;
        var line = 'navi_account        : ';
        if (!state) {
            line += 'signed out';
        } else {
            var left = Math.max(0, Math.round((state.mintedAt + DAY - Date.now()) / 60000));
            line += 'signed in  name=' + mask(state.name)
                + '  id=' + state.id.slice(0, 4) + '…  expires in ' + left + ' min';
        }
        var text = panel.textContent || '';
        if (text.indexOf('navi_account        :') !== -1) {
            panel.textContent = text.replace(/^navi_account        :.*$/m, line);
        } else {
            panel.textContent = text + '\n' + line;
        }
    }

    /* -------------------------------------------------------------- wiring */

    function bindLogin() {
        var url = loginUrl();
        if (!url) return;
        var nodes = root.document.querySelectorAll('.account-entry .account-login');
        for (var index = 0; index < nodes.length; index++) {
            nodes[index].setAttribute('href', url);
            nodes[index].addEventListener('pointerdown', onActivate);
            nodes[index].addEventListener('click', onActivate);
        }
    }

    function onActivate(event) {
        // Middle click (1) opens the provider in a new tab; the marker lives in
        // localStorage precisely so that tab can still find it. Right click (2)
        // is not a navigation and is ignored.
        if (event && typeof event.button === 'number' && event.button > 1) return;
        markPending();
    }

    function bindLogout() {
        root.document.addEventListener('click', function (event) {
            var node = event.target;
            while (node && node !== root.document) {
                if (node.classList && node.classList.contains('account-logout')) {
                    event.preventDefault();
                    clearState();
                    clearPending();
                    render(null);
                    debug(null);
                    return;
                }
                node = node.parentNode;
            }
        }, true);
    }

    function start() {
        var now = Date.now();
        var state = readState(now);
        var pending = readPending(now);

        render(state);
        debug(state);

        if (!state && !pending) return;

        assertSession().then(function (result) {
            var decision = plan({ now: now, state: state, pending: pending, result: result });
            if (decision.action === 'clear') {
                clearState();
                clearPending();
                render(null);
                debug(null);
                return;
            }
            if (decision.action === 'keep') return;
            clearPending();
            writeState(decision.state, now);
            render(decision.state);
            debug(decision.state);
        });
    }

    function boot() {
        if (!config().api) return;
        function run() {
            bindLogin();
            bindLogout();
            start();
        }
        if (root.document.readyState === 'loading') {
            root.document.addEventListener('DOMContentLoaded', run);
        } else {
            run();
        }
    }

    return {
        COOKIE: COOKIE,
        PENDING_KEY: PENDING_KEY,
        DAY: DAY,
        PENDING_TTL: PENDING_TTL,
        sanitizeName: sanitizeName,
        sanitizeAvatar: sanitizeAvatar,
        parseState: parseState,
        isExpired: isExpired,
        maxAgeFor: maxAgeFor,
        normalize: normalize,
        plan: plan,
        loginPath: loginPath,
        loginUrl: loginUrl,
        graphemes: graphemes,
        mask: mask,
        render: render,
        start: start,
        boot: boot
    };
}));

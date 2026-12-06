// Contract tests for the sign-in module (assets/js/account.js).
//
//   node script/test-account.js
//
// The module is loaded against a fake window so the cookie / storage / DOM
// rules can be exercised without a browser.
'use strict';

const path = require('path');

let failures = 0;
let checks = 0;

function check(condition, message) {
    checks += 1;
    if (!condition) {
        failures += 1;
        console.error('  FAIL ' + message);
    }
}

function equal(actual, expected, message) {
    check(actual === expected, message + ' (got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected) + ')');
}

/* ------------------------------------------------------------ fake window */

function element(extra) {
    const node = Object.assign({
        className: '',
        textContent: '',
        style: {},
        hidden: false,
        firstChild: null,
        appendChild(child) {
            this.firstChild = child;
            return child;
        },
        removeChild() {
            this.firstChild = null;
        }
    }, extra || {});
    Object.defineProperty(node, 'innerHTML', {
        get() {
            return '';
        },
        set() {
            throw new Error('innerHTML must never be used for user text');
        }
    });
    return node;
}

function accountNode(nameEl, faceEl, loginEl, userEl, logoutEl, outEl) {
    return {
        attrs: {},
        setAttribute(key, value) {
            this.attrs[key] = value;
        },
        querySelectorAll(selector) {
            if (selector === '.account-name') return [nameEl];
            if (selector === '.account-face') return [faceEl];
            return [];
        },
        querySelector(selector) {
            if (selector === '.account-login') return loginEl;
            if (selector === '.account-user') return userEl;
            if (selector === '.account-logout') return logoutEl;
            if (selector === '.account-out') return outEl || null;
            return null;
        }
    };
}

const fake = {
    NAVI_ACCOUNT_NO_BOOT: true,
    NAVI_ACCOUNT: {
        login: 'https://accounts.euarne.com/euarne-signin/navi',
        api: 'https://accounts.euarne.com/api/session',
        avatar: 'https://accounts.euarne.com/'
    },
    SITE_I18N: { account: { login: 'Sign in', logout: 'Sign out', signed_in: 'Signed in' } },
    location: { pathname: '/ja/customize/', search: '?debug=1', protocol: 'https:' },
    localStorage: {
        store: {},
        getItem(key) {
            return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
        },
        setItem(key, value) {
            this.store[key] = String(value);
        },
        removeItem(key) {
            delete this.store[key];
        }
    },
    document: {
        cookie: '',
        readyState: 'complete',
        createElement() {
            return element();
        },
        querySelectorAll() {
            return [];
        },
        querySelector() {
            return null;
        },
        addEventListener() {
            /* no-op */
        }
    },
    fetch() {
        return Promise.reject(new Error('not configured'));
    }
};

global.window = fake;
const account = require(path.join(__dirname, '..', 'assets', 'js', 'account.js'));

const now = 1765000000000;
const state = (overrides) => Object.assign({ id: 'u_1', name: 'bob', avatar: '', authTime: 1, mintedAt: now }, overrides || {});

/* ------------------------------------------------------------------ tests */

console.log('account: text sanitising');
equal(account.sanitizeName('  alice  '), 'alice', 'trims spaces');
equal(account.sanitizeName('a\u202Eb\u200Bc'), 'abc', 'strips bidi override and zero-width space');
equal(account.sanitizeName('x\u0000y\u001Fz'), 'xyz', 'strips C0 controls');
equal(account.sanitizeName('👨\u200D👩\u200D👧'), '👨\u200D👩\u200D👧', 'keeps ZWJ emoji sequences');
equal(account.sanitizeName('می\u200Cخواهم'), 'می\u200Cخواهم', 'keeps ZWNJ');
equal(account.sanitizeName('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>', 'keeps angle brackets as text');
equal(account.sanitizeName(null), '', 'null becomes empty');
equal(account.sanitizeName(42), '', 'non-string becomes empty');
equal(account.graphemes(account.sanitizeName('한'.repeat(200))).length, 64, 'caps at 64 graphemes');

console.log('account: avatar allowlist');
equal(account.sanitizeAvatar('https://accounts.euarne.com/avatar/u/abc'), 'https://accounts.euarne.com/avatar/u/abc', 'accepts provider URL');
equal(account.sanitizeAvatar('https://accounts.euarne.com.evil.com/avatar/u/abc'), '', 'rejects look-alike host');
equal(account.sanitizeAvatar('http://accounts.euarne.com/avatar/u/abc'), '', 'rejects plain http');
equal(account.sanitizeAvatar('javascript:alert(1)'), '', 'rejects javascript URL');
equal(account.sanitizeAvatar('https://evil.com/a.png'), '', 'rejects other hosts');
equal(account.sanitizeAvatar(null), '', 'rejects null');

console.log('account: cookie state');
const raw = encodeURIComponent(JSON.stringify(state({ name: '张三' })));
const parsed = account.parseState(raw);
equal(parsed && parsed.id, 'u_1', 'parses id');
equal(parsed && parsed.name, '张三', 'parses non-ASCII name');
equal(account.parseState('not-json'), null, 'rejects broken payload');
equal(account.parseState(encodeURIComponent('{"name":"x"}')), null, 'requires id');
equal(account.parseState(encodeURIComponent('{"id":"x"}')), null, 'requires mintedAt');
equal(account.parseState(''), null, 'empty cookie is no state');
equal(account.isExpired({ mintedAt: now - account.DAY + 1 }, now), false, 'fresh');
equal(account.isExpired({ mintedAt: now - account.DAY }, now), true, 'exactly 24h old is expired');
equal(account.maxAgeFor({ mintedAt: now - 6 * 3600 * 1000 }, now), 18 * 3600, 'max-age counts from mintedAt');

console.log('account: provider call');
equal(
    account.loginUrl(),
    'https://accounts.euarne.com/euarne-signin/navi?next=%2Fja%2Fcustomize%2F%3Fdebug%3D1',
    'next is encodeURIComponent(pathname + search)'
);
equal(account.loginPath(), '/ja/customize/?debug=1', 'login path keeps the query string');

console.log('account: assertion payload');
equal(account.normalize({ signedIn: false }), false, 'signedIn:false');
equal(account.normalize({ signedIn: true, id: 'u_2', name: 'bob' }).name, 'bob', 'signedIn:true');
equal(account.normalize({ signedIn: true }), null, 'missing id is malformed');
equal(account.normalize({ signedIn: 'yes' }), null, 'non-boolean is malformed');
equal(account.normalize(null), null, 'null payload is malformed');
equal(account.normalize({ signedIn: true, id: 'u_3', name: 'x' }).avatar, '', 'absent avatar becomes empty');

console.log('account: policy');
equal(account.plan({ now: now, state: null, pending: false, result: false }).action, 'clear', 'signed out clears');
equal(account.plan({ now: now, state: null, pending: false, result: null }).action, 'keep', 'failure keeps the view');
const minted = account.plan({ now: now, state: null, pending: true, result: { id: 'u', name: 'n', avatar: '', authTime: 7 } });
equal(minted.action, 'mint', 'pending + signedIn mints');
equal(minted.state.mintedAt, now, 'mint stamps now');
equal(minted.state.authTime, 7, 'mint keeps the provider authTime');
const refreshed = account.plan({
    now: now,
    state: state({ name: 'old', mintedAt: now - 3600 * 1000 }),
    pending: false,
    result: { id: 'u_1', name: 'new', avatar: '', authTime: 1 }
});
equal(refreshed.action, 'refresh', 'silent check refreshes');
equal(refreshed.state.name, 'new', 'refresh updates the name');
equal(refreshed.state.mintedAt, now - 3600 * 1000, 'refresh never extends the 24h window');
const relogin = account.plan({
    now: now,
    state: state({ mintedAt: now - 3600 * 1000 }),
    pending: true,
    result: { id: 'u_1', name: 'new', avatar: '', authTime: 1 }
});
equal(relogin.action, 'mint', 'an explicit login remints');

console.log('account: rendering');
const nameEl = element();
const faceEl = element();
const loginEl = element();
const userEl = element();
const logoutEl = element();
const outEl = element();
const entry = accountNode(nameEl, faceEl, loginEl, userEl, logoutEl, outEl);
fake.document.querySelectorAll = function (selector) {
    return selector === '.account-entry' ? [entry] : [];
};

account.render(state({ name: '<img src=x onerror=alert(1)>' }));
equal(entry.attrs['data-account-state'], 'in', 'switches to the signed-in view');
equal(nameEl.textContent, '<img src=x onerror=alert(1)>', 'name is written as text');
check(loginEl.hidden === true, 'hides the sign-in entry');
check(userEl.hidden === false, 'shows the user block');
check(logoutEl.hidden === false, 'shows the sign-out entry');
check(outEl.hidden === true, 'hides the signed-out block');
check(faceEl.firstChild && faceEl.firstChild.className === 'account-initial', 'falls back to an initial');
equal(faceEl.firstChild.textContent, '<', 'initial comes from the first grapheme');

account.render(state({ name: '' }));
equal(nameEl.textContent, 'Signed in', 'empty name falls back to the localised label');

account.render(null);
equal(entry.attrs['data-account-state'], 'out', 'switches back to the signed-out view');
equal(nameEl.textContent, '', 'clears the name');
check(loginEl.hidden === false, 'shows the sign-in entry again');
check(outEl.hidden === false, 'shows the signed-out block again');

account.render(state({ avatar: 'https://accounts.euarne.com/avatar/u/9' }));
equal(faceEl.firstChild.className, 'account-avatar', 'uses the provider avatar when allowed');
equal(faceEl.firstChild.referrerPolicy, 'no-referrer', 'avatar request carries no referrer');

/* --------------------------------------------------------- lifecycle ---- */

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function lifecycle() {
    console.log('account: cookie lifecycle');

    const live = 'navi_account=' + encodeURIComponent(JSON.stringify(state({ mintedAt: Date.now() - 1000 })));
    fake.document.cookie = live;
    fake.fetch = () => Promise.reject(new Error('offline'));
    account.start();
    await tick();
    equal(fake.document.cookie, live, 'network failure keeps the signed-in state');

    fake.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ signedIn: false }) });
    account.start();
    await tick();
    equal(fake.document.cookie, 'navi_account=; Path=/; Max-Age=0; SameSite=Lax; Secure', 'signedIn:false deletes the state');

    let called = 0;
    fake.document.cookie = 'navi_account=' + encodeURIComponent(JSON.stringify(state({ mintedAt: Date.now() - 25 * 3600 * 1000 })));
    fake.fetch = () => {
        called += 1;
        return Promise.reject(new Error('must not be called'));
    };
    account.start();
    await tick();
    equal(called, 0, 'an expired cookie is never validated');
    equal(fake.document.cookie, 'navi_account=; Path=/; Max-Age=0; SameSite=Lax; Secure', 'an expired cookie is deleted');

    fake.document.cookie = '';
    fake.localStorage.setItem(account.PENDING_KEY, String(Date.now()));
    fake.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ signedIn: true, id: 'u_7', name: 'zed', avatar: null, authTime: 12 }) });
    account.start();
    await tick();
    const match = /^navi_account=([^;]*)/.exec(fake.document.cookie);
    check(!!match, 'a return from the provider writes the state');
    const written = match ? JSON.parse(decodeURIComponent(match[1])) : {};
    equal(written.id, 'u_7', 'the minted state carries the id');
    equal(written.name, 'zed', 'the minted state carries the name');
    equal(written.avatar, '', 'a null avatar becomes empty');
    check(Math.abs(written.mintedAt - Date.now()) < 5000, 'the minted state is stamped now');
    check(/Max-Age=86[34]\d\d/.test(fake.document.cookie), 'the minted cookie gets a ~24h max-age');
    check(fake.localStorage.getItem(account.PENDING_KEY) === null, 'the pending marker is consumed');
}

lifecycle().then(function () {
    console.log('');
    if (failures) {
        console.error('account: ' + failures + ' of ' + checks + ' checks failed');
        process.exitCode = 1;
        return;
    }
    console.log('account: ' + checks + ' checks passed');
}).catch(function (error) {
    console.error(error);
    process.exitCode = 1;
});

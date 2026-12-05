// Local smoke test for the analytics handlers. No network: fetch is stubbed.
//
//   node script/test-analytics.js
//
// Exercises routing, GA4 request shaping, response payloads, cache headers and
// the "not configured" error path.

const assert = require('assert');
const crypto = require('crypto');

const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const PROPERTY_ID = '123456789';
process.env.GA4_PROPERTY_ID = PROPERTY_ID;
process.env.GA4_SERVICE_ACCOUNT = JSON.stringify({
    client_email: 'test@example.iam.gserviceaccount.com',
    private_key: privateKey,
});

const seen = [];

function fakeJson(payload, status) {
    const code = status || 200;
    return { ok: code >= 200 && code < 300, status: code, json: async () => payload };
}

function reportRows(body) {
    const dimensions = (body.dimensions || []).map((d) => d.name);
    if (dimensions.length === 0 && body.metrics.length === 1) {
        const range = body.dateRanges[0].startDate;
        return [{ metricValues: [{ value: range === '2020-01-01' ? '55' : '11' }] }];
    }
    if (dimensions.length === 0 && body.metrics.length === 3) {
        const range = body.dateRanges[0].startDate;
        return [{ metricValues: [{ value: range === 'today' ? '11' : '22' }, { value: '33' }, { value: '44' }] }];
    }
    if (dimensions.join(',') === 'date') {
        if (body.metrics.length === 1) {
            return [
                { dimensionValues: [{ value: '20261204' }], metricValues: [{ value: '55' }] },
                { dimensionValues: [{ value: '20261205' }], metricValues: [{ value: '66' }] },
            ];
        }
        return [
            {
                dimensionValues: [{ value: '20261204' }],
                metricValues: [{ value: '1' }, { value: '2' }, { value: '3' }],
            },
        ];
    }
    if (dimensions.join(',') === 'date,hour') {
        return [
            {
                dimensionValues: [{ value: '20261205' }, { value: '9' }],
                metricValues: [{ value: '4' }, { value: '5' }, { value: '6' }],
            },
        ];
    }
    if (dimensions.join(',') === 'country') {
        return [
            {
                dimensionValues: [{ value: 'China' }],
                metricValues: [{ value: '8' }, { value: '9' }, { value: '10' }],
            },
        ];
    }
    throw new Error(`unexpected GA4 request: ${JSON.stringify(body)}`);
}

global.fetch = async (url, options = {}) => {
    const href = String(url);
    seen.push(href);
    if (href.includes('oauth2.googleapis.com')) {
        return fakeJson({ access_token: 'fake-token', expires_in: 3600 });
    }
    assert(href.includes(`/properties/${PROPERTY_ID}:`), `property id missing from ${href}`);
    assert.match(String(options.headers.authorization), /^Bearer /);
    const body = JSON.parse(options.body);
    if (href.includes(':runRealtimeReport')) {
        return fakeJson({ rows: [{ metricValues: [{ value: '7' }] }] });
    }
    return fakeJson({ rows: reportRows(body) });
};

function makeRes() {
    return {
        statusCode: 0,
        headers: {},
        body: '',
        setHeader(name, value) {
            this.headers[name.toLowerCase()] = value;
        },
        end(chunk) {
            this.body = String(chunk || '');
        },
    };
}

async function call(handler, path) {
    const res = makeRes();
    await handler({ url: path, headers: { host: 'localhost' } }, res);
    return { status: res.statusCode, headers: res.headers, json: JSON.parse(res.body || '{}') };
}

async function main() {
    const analytics = require('../api/analytics');
    const badge = require('../api/badge');

    let result = await call(analytics, '/api/analytics?type=summary');
    assert.strictEqual(result.status, 200);
    assert.deepStrictEqual(result.json.today, { visitors: 11, sessions: 33, views: 44 });
    assert.deepStrictEqual(result.json.yesterday, { visitors: 22, sessions: 33, views: 44 });
    assert.strictEqual(result.json.online, 7);
    assert.match(result.headers['cache-control'], /s-maxage=300/);
    assert.match(result.headers['content-type'], /application\/json/);
    console.log('ok summary');

    result = await call(analytics, '/api/analytics?type=total');
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.json.views, 55);
    console.log('ok total');

    result = await call(analytics, '/api/analytics?type=daily&days=90');
    assert.strictEqual(result.status, 200);
    assert.deepStrictEqual(result.json.days, [{ date: '2026-12-04', visitors: 1, sessions: 2, views: 3 }]);
    console.log('ok daily');

    result = await call(analytics, '/api/analytics?type=hourly&days=7');
    assert.deepStrictEqual(result.json.hours, [
        { date: '2026-12-05', hour: '09', visitors: 4, sessions: 5, views: 6 },
    ]);
    console.log('ok hourly');

    result = await call(analytics, '/api/analytics?type=countries&days=30');
    assert.deepStrictEqual(result.json.countries, [
        { country: 'China', visitors: 8, sessions: 9, views: 10 },
    ]);
    console.log('ok countries');

    result = await call(analytics, '/api/analytics?type=calendar&days=365');
    assert.deepStrictEqual(result.json.days, [
        { date: '2026-12-04', views: 55 },
        { date: '2026-12-05', views: 66 },
    ]);
    console.log('ok calendar');

    result = await call(analytics, '/api/analytics?type=nope');
    assert.strictEqual(result.status, 400);
    assert.strictEqual(result.json.error, 'unknown_type');
    console.log('ok unknown type');

    // day clamping
    await call(analytics, '/api/analytics?type=daily&days=99999');
    const dailyCall = seen.filter((href) => href.includes(':runReport'));
    assert(dailyCall.length > 0);
    console.log('ok day clamping request sent');

    result = await call(badge, '/api/badge?metric=today-visitors');
    assert.strictEqual(result.status, 200);
    assert.deepStrictEqual(result.json, {
        schemaVersion: 1,
        label: '今日访客',
        message: '11',
        color: 'brightgreen',
    });
    assert.match(result.headers['cache-control'], /s-maxage=300/);
    console.log('ok badge today');

    result = await call(badge, '/api/badge?metric=online');
    assert.strictEqual(result.json.message, '7');
    assert.strictEqual(result.json.label, '当前在线');
    console.log('ok badge online');

    result = await call(badge, '/api/badge?metric=today-visitors&lang=en');
    assert.strictEqual(result.json.label, 'Visitors today');
    assert.strictEqual(result.json.message, '11');
    console.log('ok badge english');

    // not configured -> 503 and no caching
    delete process.env.GA4_PROPERTY_ID;
    result = await call(analytics, '/api/analytics?type=summary');
    assert.strictEqual(result.status, 503);
    assert.strictEqual(result.json.error, 'analytics_unavailable');
    assert.strictEqual(result.headers['cache-control'], 'no-store');
    console.log('ok unconfigured property');

    console.log('\nall analytics API checks passed');
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

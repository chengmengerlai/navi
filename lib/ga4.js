// Shared GA4 Data API helpers (Node 18+: built-in fetch + crypto, no dependencies).
//
// Credentials come from environment variables and never reach the browser:
//   GA4_PROPERTY_ID          numeric property id, e.g. "123456789"
//   GA4_SERVICE_ACCOUNT      service-account JSON as a single string, or
//   GA4_SERVICE_ACCOUNT_B64  the same JSON, base64-encoded (handy on Vercel)

const crypto = require('crypto');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const API_BASE = 'https://analyticsdata.googleapis.com/v1beta';

let tokenCache = { token: '', expiresAt: 0 };

function base64url(value) {
    return Buffer.from(value).toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function readCredentials() {
    const encoded = process.env.GA4_SERVICE_ACCOUNT_B64;
    const raw = encoded
        ? Buffer.from(encoded, 'base64').toString('utf8')
        : process.env.GA4_SERVICE_ACCOUNT;
    if (!raw) throw new Error('GA4 credentials are not configured');
    let credentials;
    try {
        // Strip a UTF-8 BOM that some editors add when re-saving the key.
        credentials = JSON.parse(raw.replace(/^\uFEFF/, '').trim());
    } catch (err) {
        throw new Error('GA4 credentials are not valid JSON');
    }
    if (!credentials.client_email || !credentials.private_key) {
        throw new Error('GA4 credentials must contain client_email and private_key');
    }
    return credentials;
}

function propertyId() {
    const id = String(process.env.GA4_PROPERTY_ID || '').trim();
    if (!id) throw new Error('GA4_PROPERTY_ID is not configured');
    return id;
}

async function getAccessToken() {
    const now = Math.floor(Date.now() / 1000);
    if (tokenCache.token && tokenCache.expiresAt - 60 > now) return tokenCache.token;

    const credentials = readCredentials();
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64url(JSON.stringify({
        iss: credentials.client_email,
        scope: SCOPE,
        aud: TOKEN_URL,
        iat: now,
        exp: now + 3600,
    }));
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${claims}`);
    const assertion = `${header}.${claims}.${base64url(signer.sign(credentials.private_key))}`;

    const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) {
        throw new Error(`GA4 token request failed: ${data.error_description || data.error || response.status}`);
    }
    tokenCache = {
        token: data.access_token,
        expiresAt: now + Number(data.expires_in || 3600),
    };
    return tokenCache.token;
}

async function call(method, body) {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE}/properties/${propertyId()}:${method}`, {
        method: 'POST',
        headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
        },
        body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(`GA4 ${method} failed: ${(data.error && data.error.message) || response.status}`);
    }
    return data;
}

const METRICS = [
    { name: 'activeUsers' },
    { name: 'sessions' },
    { name: 'screenPageViews' },
];

function runReport(body) {
    return call('runReport', body);
}

function runRealtimeReport(body) {
    return call('runRealtimeReport', body);
}

module.exports = {
    METRICS,
    runReport,
    runRealtimeReport,
};

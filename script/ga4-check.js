// Local self-check for the GA4 credentials used by /api/analytics.
//
//   node script/ga4-check.js path/to/service-account.json
//
// or, when the key is already in the environment:
//
//   GA4_PROPERTY_ID=123456789 GA4_SERVICE_ACCOUNT_B64=... node script/ga4-check.js
//
// The private key is never printed; only the service-account e-mail and the
// property id are echoed, so the output is safe to share.

const fs = require('fs');
const path = require('path');

function loadCredentials() {
    const file = process.argv[2];
    if (file) {
        const text = fs.readFileSync(path.resolve(file), 'utf8');
        process.env.GA4_SERVICE_ACCOUNT = text;
        return JSON.parse(text.replace(/^\uFEFF/, ''));
    }
    const encoded = process.env.GA4_SERVICE_ACCOUNT_B64;
    const raw = encoded
        ? Buffer.from(encoded, 'base64').toString('utf8')
        : process.env.GA4_SERVICE_ACCOUNT;
    if (!raw) {
        console.error('No credentials found.');
        console.error('  Pass the key file: node script/ga4-check.js path/to/key.json');
        console.error('  or set GA4_SERVICE_ACCOUNT_B64 / GA4_SERVICE_ACCOUNT.');
        process.exit(2);
    }
    return JSON.parse(raw.replace(/^\uFEFF/, '').trim());
}

async function main() {
    const credentials = loadCredentials();
    const propertyId = String(process.env.GA4_PROPERTY_ID || '').trim();
    if (!propertyId) {
        console.error('GA4_PROPERTY_ID is not set.');
        process.exit(2);
    }

    console.log('property id :', propertyId);
    console.log('client_email:', credentials.client_email);
    console.log('calling GA4 Data API ...');

    const { runReport } = require('../lib/ga4');
    const data = await runReport({
        dateRanges: [{ startDate: 'today', endDate: 'today' }],
        metrics: [{ name: 'activeUsers' }],
    });
    const row = data.rows && data.rows[0];
    const value = row && row.metricValues[0] ? Number(row.metricValues[0].value) : 0;

    console.log('today activeUsers:', value);
    console.log('OK: credentials, property id and Data API access all work.');
}

main().catch((error) => {
    const message = error && error.message ? error.message : String(error);
    console.error('FAILED:', message);
    if (/PERMISSION_DENIED|403/i.test(message)) {
        console.error('Hint: GA4 -> Admin -> Property access management -> add the service-account e-mail as Viewer.');
    }
    if (/has not been used|SERVICE_DISABLED|not enabled/i.test(message)) {
        console.error('Hint: enable the Google Analytics Data API in the same Google Cloud project.');
    }
    if (/invalid_grant|unauthorized_client/i.test(message)) {
        console.error('Hint: the key may be revoked or the clock is off; generate a new key.');
    }
    process.exitCode = 1;
});

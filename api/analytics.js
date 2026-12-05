// GET /api/analytics?type=summary|total|daily|hourly|countries|calendar
//
// Read-only proxy in front of the GA4 Data API. The /analytics/ page and the
// footer counters call this endpoint; service-account credentials stay in the
// server environment and never reach the browser.
//
// GA4 metric mapping (Matomo -> GA4):
//   visitors  -> activeUsers
//   sessions  -> sessions        (was "visits")
//   views     -> screenPageViews (was "actions")

const { METRICS, runReport, runRealtimeReport } = require('../lib/ga4');
const { sendJson } = require('../lib/http');

const DAY_DEFAULTS = { daily: 90, hourly: 7, countries: 30, calendar: 365 };
const DAY_MAX = { daily: 400, hourly: 30, countries: 400, calendar: 400 };
const CACHE_SECONDS = 300;

function num(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function metricValuesOf(row) {
    const values = row.metricValues || [];
    return {
        visitors: num(values[0] && values[0].value),
        sessions: num(values[1] && values[1].value),
        views: num(values[2] && values[2].value),
    };
}

// GA4 returns dates as "20261205"; charts want "2026-12-05".
function isoDate(value) {
    return /^\d{8}$/.test(value)
        ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
        : value;
}

function readDays(raw, type) {
    const fallback = DAY_DEFAULTS[type];
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
    return Math.min(parsed, DAY_MAX[type]);
}

function todayRange() {
    return { startDate: 'today', endDate: 'today' };
}

function yesterdayRange() {
    return { startDate: 'yesterday', endDate: 'yesterday' };
}

function recentRange(days) {
    return { startDate: `${days - 1}daysAgo`, endDate: 'today' };
}

function realtimeRequest() {
    return runRealtimeReport({
        metrics: [{ name: 'activeUsers' }],
        minuteRanges: [{ startMinutesAgo: 29, endMinutesAgo: 0 }],
    });
}

async function summary() {
    const [today, yesterday, realtime] = await Promise.all([
        runReport({ dateRanges: [todayRange()], metrics: METRICS }),
        runReport({ dateRanges: [yesterdayRange()], metrics: METRICS }),
        realtimeRequest(),
    ]);
    const empty = { visitors: 0, sessions: 0, views: 0 };
    const realtimeValue = realtime.rows && realtime.rows[0];
    return {
        online: num(realtimeValue && realtimeValue.metricValues[0] && realtimeValue.metricValues[0].value),
        today: today.rows && today.rows[0] ? metricValuesOf(today.rows[0]) : empty,
        yesterday: yesterday.rows && yesterday.rows[0] ? metricValuesOf(yesterday.rows[0]) : empty,
    };
}

// Cumulative page views since the property started collecting. GA4 clamps the
// start date to whatever data it still retains, so an old date is harmless.
async function total() {
    const data = await runReport({
        dateRanges: [{ startDate: '2020-01-01', endDate: 'today' }],
        metrics: [{ name: 'screenPageViews' }],
    });
    const row = data.rows && data.rows[0];
    return { views: num(row && row.metricValues[0] && row.metricValues[0].value) };
}

async function daily(days) {
    const data = await runReport({
        dateRanges: [recentRange(days)],
        dimensions: [{ name: 'date' }],
        metrics: METRICS,
        orderBys: [{ dimension: { dimensionName: 'date' } }],
        limit: 1000,
    });
    return {
        days: (data.rows || []).map((row) => ({
            date: isoDate(row.dimensionValues[0].value),
            ...metricValuesOf(row),
        })),
    };
}

async function hourly(days) {
    const data = await runReport({
        dateRanges: [recentRange(days)],
        dimensions: [{ name: 'date' }, { name: 'hour' }],
        metrics: METRICS,
        orderBys: [{ dimension: { dimensionName: 'date' } }],
        limit: 5000,
    });
    return {
        hours: (data.rows || []).map((row) => ({
            date: isoDate(row.dimensionValues[0].value),
            hour: String(row.dimensionValues[1].value).padStart(2, '0'),
            ...metricValuesOf(row),
        })),
    };
}

async function countries(days) {
    const data = await runReport({
        dateRanges: [recentRange(days)],
        dimensions: [{ name: 'country' }],
        metrics: METRICS,
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
        limit: 250,
    });
    return {
        countries: (data.rows || []).map((row) => ({
            country: row.dimensionValues[0].value,
            ...metricValuesOf(row),
        })),
    };
}

async function calendar(days) {
    const data = await runReport({
        dateRanges: [recentRange(days)],
        dimensions: [{ name: 'date' }],
        metrics: [{ name: 'screenPageViews' }],
        orderBys: [{ dimension: { dimensionName: 'date' } }],
        limit: 1000,
    });
    return {
        days: (data.rows || []).map((row) => ({
            date: isoDate(row.dimensionValues[0].value),
            views: num(row.metricValues[0].value),
        })),
    };
}

async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const type = (url.searchParams.get('type') || 'summary').toLowerCase();

    try {
        let payload;
        if (type === 'summary') {
            payload = await summary();
        } else if (type === 'total') {
            payload = await total();
        } else if (type === 'daily') {
            payload = await daily(readDays(url.searchParams.get('days'), 'daily'));
        } else if (type === 'hourly') {
            payload = await hourly(readDays(url.searchParams.get('days'), 'hourly'));
        } else if (type === 'countries') {
            payload = await countries(readDays(url.searchParams.get('days'), 'countries'));
        } else if (type === 'calendar') {
            payload = await calendar(readDays(url.searchParams.get('days'), 'calendar'));
        } else {
            sendJson(res, 400, { error: 'unknown_type', allowed: Object.keys(DAY_DEFAULTS) }, 0);
            return;
        }
        sendJson(res, 200, { updatedAt: new Date().toISOString(), ...payload }, CACHE_SECONDS);
    } catch (error) {
        console.error('[api/analytics]', error && error.message ? error.message : error);
        sendJson(res, 503, {
            error: 'analytics_unavailable',
            message: error && error.message ? error.message : String(error),
        }, 0);
    }
}

module.exports = handler;

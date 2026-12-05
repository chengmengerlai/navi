// GET /api/badge?metric=today-visitors|online
//
// Shields.io "endpoint" badge payload:
//   https://img.shields.io/endpoint?url=<encoded url of this endpoint>
//
// Always answers 200 with a valid schema so a broken query shows a grey dash
// instead of a red "invalid" badge.

const { runReport, runRealtimeReport } = require('../lib/ga4');
const { sendJson } = require('../lib/http');

const CACHE_SECONDS = 300;

const LABELS = {
    zh: { today: '今日访客', online: '当前在线' },
    'zh-tw': { today: '今日訪客', online: '目前線上' },
    en: { today: 'Visitors today', online: 'Online now' },
    ja: { today: '本日の訪問者', online: 'オンライン' },
    ko: { today: '오늘 방문자', online: '현재 접속자' },
    fr: { today: "Visiteurs aujourd'hui", online: 'En ligne' },
    de: { today: 'Besucher heute', online: 'Jetzt online' },
    ru: { today: 'Посетители сегодня', online: 'Сейчас онлайн' },
    el: { today: 'Επισκέπτες σήμερα', online: 'Σε σύνδεση' },
};

function num(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

async function todayVisitors() {
    const data = await runReport({
        dateRanges: [{ startDate: 'today', endDate: 'today' }],
        metrics: [{ name: 'activeUsers' }],
    });
    const row = data.rows && data.rows[0];
    return num(row && row.metricValues[0] && row.metricValues[0].value);
}

async function onlineVisitors() {
    const data = await runRealtimeReport({
        metrics: [{ name: 'activeUsers' }],
        minuteRanges: [{ startMinutesAgo: 29, endMinutesAgo: 0 }],
    });
    const row = data.rows && data.rows[0];
    return num(row && row.metricValues[0] && row.metricValues[0].value);
}

async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const metric = (url.searchParams.get('metric') || 'today-visitors').toLowerCase();
    const labels = LABELS[(url.searchParams.get('lang') || 'zh').toLowerCase()] || LABELS.zh;

    let label = labels.today;
    let message = '—';
    let color = 'lightgrey';

    try {
        if (metric === 'online') {
            label = labels.online;
            message = String(await onlineVisitors());
            color = 'brightgreen';
        } else if (metric === 'today-visitors') {
            message = String(await todayVisitors());
            color = 'brightgreen';
        } else {
            sendJson(res, 200, {
                schemaVersion: 1,
                label: 'analytics',
                message: 'unknown metric',
                color: 'red',
            }, 0);
            return;
        }
    } catch (error) {
        console.error('[api/badge]', error && error.message ? error.message : error);
    }

    sendJson(res, 200, { schemaVersion: 1, label, message, color }, CACHE_SECONDS);
}

module.exports = handler;

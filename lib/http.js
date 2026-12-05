// Small response helper so the handlers also run on a plain Node server.

function sendJson(res, statusCode, body, maxAge) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // Public read-only data: allow the site to consume the endpoint from another
    // origin too (e.g. when the endpoint is hosted on a Worker or a VPS).
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
        'Cache-Control',
        maxAge > 0
            ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`
            : 'no-store'
    );
    res.statusCode = statusCode;
    res.end(JSON.stringify(body));
}

module.exports = { sendJson };

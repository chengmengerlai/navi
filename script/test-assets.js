#!/usr/bin/env node
// Guards the local image assets and the two places that hard-code them:
// the masthead pool (masthead.css bgN rules x common.js) and the brand marks
// (_config.yml logo keys). Both drifted once: a bg17 rule pointed at a picture
// that was never committed, two `logo` files were byte-identical copies, and
// three JPEG duplicates were served but never requested.
//
//   node script/test-assets.js
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

let checks = 0;

function check(condition, message) {
    checks += 1;
    if (!condition) throw new Error('FAILED: ' + message);
}

function equal(actual, expected, message) {
    check(actual === expected, message + ' (got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected) + ')');
}

/* ------------------------------------------------------------ masthead pool */

const masthead = read('assets/css/masthead.css');
const common = read('assets/js/common.js');
const poolDir = 'images/backgrounds';

const poolNumbers = [...masthead.matchAll(/\.bg(\d+):after\s*\{[^}]*url\('\/images\/backgrounds\/(\d+)\.jpg'\)/g)]
    .map((m) => ({ cls: Number(m[1]), file: Number(m[2]) }));

check(poolNumbers.length > 0, 'masthead.css declares at least one bgN rule');
poolNumbers.forEach(({ cls, file }) => {
    equal(cls, file, `bg${cls} rule points at the same numbered picture`);
    check(exists(`${poolDir}/${file}.jpg`), `images/backgrounds/${file}.jpg exists`);
});

const sorted = poolNumbers.map((p) => p.cls).sort((a, b) => a - b);
equal(sorted[0], 1, 'the pool starts at bg1');
sorted.forEach((n, i) => equal(n, i + 1, `the pool has no gap at bg${n}`));

const poolFiles = fs.readdirSync(path.join(ROOT, poolDir)).filter((f) => f.endsWith('.jpg'));
equal(poolNumbers.length, poolFiles.length, 'every picture on disk has a bgN rule');

const range = common.match(/addClass\(`bg\$\{Math\.floor\(Math\.random\(\) \* (\d+)\) \+ 1\}`\)/);
check(range, 'common.js picks from the pool with Math.floor(random * N) + 1');
equal(Number(range[1]), poolNumbers.length, 'common.js range matches the number of bgN rules');

/* ------------------------------------------------------------- brand images */

const config = read('_config.yml');
const configValue = (key) => {
    const hit = config.match(new RegExp(`^${key}:\\s*(\\S+)\\s*$`, 'm'));
    return hit ? hit[1] : null;
};

const logoWhite = configValue('logo_white');
const logoDark = configValue('logo_dark');
const logoPng = configValue('logo');

[['logo_white', logoWhite], ['logo_dark', logoDark], ['logo', logoPng]].forEach(([key, value]) => {
    check(value, `_config.yml defines ${key}`);
    check(exists(value.replace(/^\//, '')), `${key} (${value}) exists on disk`);
});

check(logoWhite.endsWith('.svg') && logoDark.endsWith('.svg'), 'both mark variants are vectors');
equal(logoWhite, '/images/logo-white.svg', 'the mark for dark surfaces is logo-white.svg');
equal(logoDark, '/images/logo-dark.svg', 'the spare variant is logo-dark.svg; nothing renders it today');

function digest(rel) {
    return crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
}

check(digest(logoWhite.replace(/^\//, '')) !== digest(logoDark.replace(/^\//, '')),
    'logo-dark.svg is a real variant, not a byte copy of logo-white.svg');

const markFiles = fs.readdirSync(path.join(ROOT, 'images')).filter((f) => f.startsWith('logo'));
const referenced = new Set([logoWhite, logoDark, logoPng].map((p) => p.replace(/^\//, '').replace('images/', '')));
markFiles.forEach((f) => check(referenced.has(f), `images/${f} is referenced by _config.yml`));

/* -------------------------------------------------- every local picture hits */

const sources = [
    ...fs.readdirSync(path.join(ROOT, '_includes')).map((f) => `_includes/${f}`),
    ...fs.readdirSync(path.join(ROOT, '_layouts')).map((f) => `_layouts/${f}`),
    ...fs.readdirSync(path.join(ROOT, 'assets', 'css')).map((f) => `assets/css/${f}`),
];

const missing = new Set();
sources.forEach((rel) => {
    if (!/\.(html|css)$/.test(rel)) return;
    const body = read(rel).replace(/\{\{[^}]*\}\}/g, '');
    for (const m of body.matchAll(/['"(](\/images\/[A-Za-z0-9._\-\/]+\.(?:jpg|jpeg|png|svg|webp))['")]/g)) {
        const target = m[1].replace(/^\//, '');
        if (!exists(target)) missing.add(`${rel} -> ${m[1]}`);
    }
});
check(missing.size === 0, 'no template or stylesheet points at a missing picture' + (missing.size ? ': ' + [...missing].join(', ') : ''));

/* --------------------------------------------------------------------- done */

console.log('');
console.log(`assets: pool of ${poolNumbers.length} masthead pictures, 3 brand marks, no dangling reference`);
console.log(`assets: ${checks} checks passed`);

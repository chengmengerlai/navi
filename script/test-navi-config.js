// Offline tests for assets/js/navi-config.js (no browser required).
//
//   node script/test-navi-config.js

const assert = require('assert');

global.NAVI_DEFAULTS = {
    links: [{
        categories: [
            {
                name: '购物',
                name_en: 'Shopping',
                links: [{ name: '淘宝', url: 'https://www.taobao.com/' }],
            },
            {
                name: '工具',
                name_en: 'Tools',
                links: [{ name: 'VLC', url: 'https://www.videolan.org/', icon: 'play', style: 'basic' }],
            },
        ],
    }],
    services: [
        {
            id: 'bing',
            name: '必应',
            url: 'https://cn.bing.com/search?q={query}',
            shortcut: { icon: 'microsoft teal inverted', style: 'black', show: true },
        },
        {
            id: 'google',
            name: '谷歌',
            url: 'https://www.google.com/search?q={query}',
            transcode: { from: '%', to: '_' },
            shortcut: { icon: 'google red inverted', style: 'black', show: false },
        },
    ],
    serviceNames: { bing: 'Bing', google: 'Google' },
};

const memory = new Map();
global.localStorage = {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
};

const Navi = require('../assets/js/navi-config.js');

function testDefaults() {
    const config = Navi.defaults();
    assert.strictEqual(config.sections.length, 1);
    assert.strictEqual(config.sections[0].categories.length, 2);
    assert.strictEqual(config.sections[0].categories[0].links[0].name, '淘宝');
    assert.strictEqual(config.sections[0].categories[1].name_en, 'Tools');
    assert.strictEqual(config.services.length, 2);
    assert.strictEqual(config.services[0].show, true);
    assert.strictEqual(config.services[1].show, false);
    assert.strictEqual(config.services[1].name_en, 'Google');
    assert.deepStrictEqual(config.services[1].transcode, { from: '%', to: '_' });
    assert.strictEqual(Navi.storageAvailable(), true);
    console.log('ok defaults');
}

function testRoundTrip() {
    const config = Navi.defaults();
    config.sections[0].categories[0].links[0].name = '淘宝网';
    config.services[0].show = false;
    Navi.save(config);

    const loaded = Navi.load();
    assert.strictEqual(loaded.sections[0].categories[0].links[0].name, '淘宝网');
    assert.strictEqual(loaded.services[0].show, false);
    assert.ok(loaded.updatedAt);
    console.log('ok save/load round trip');
}

function testNormalizeDropsInvalid() {
    const result = Navi.normalize({
        version: 1,
        sections: [{
            categories: [
                {
                    name: 'bad',
                    links: [
                        { name: 'ok', url: 'https://example.com/' },
                        { name: 'js', url: 'javascript:alert(1)' },
                        { name: 'ftp', url: 'ftp://example.com/' },
                    ],
                },
            ],
        }],
        services: [
            { id: 'a b<script>', name: 'x', url: 'https://example.com/?q={query}' },
            { id: 'bad', name: 'y', url: 'not-a-url' },
        ],
    });
    assert.strictEqual(result.config.sections[0].categories[0].links.length, 1);
    assert.strictEqual(result.config.services.length, 1);
    assert.strictEqual(result.dropped, 3);
    assert.strictEqual(result.config.services[0].id, 'abscript');
    console.log('ok normalize drops invalid entries');
}

function testVersionGuard() {
    assert.throws(() => Navi.normalize({ version: 99, sections: [], services: [] }), /unsupported_version/);
    assert.throws(() => Navi.normalize(null), /invalid_config/);
    console.log('ok version + shape guards');
}

function testJson() {
    const text = Navi.toJson(Navi.defaults());
    const parsed = JSON.parse(text);
    assert.strictEqual(parsed.version, 1);
    assert.ok(parsed.exportedAt);
    assert.ok(Array.isArray(parsed.sections));
    assert.ok(Array.isArray(parsed.services));

    const imported = Navi.fromJson(text);
    assert.strictEqual(imported.config.services.length, 2);
    assert.strictEqual(imported.dropped, 0);
    console.log('ok json export/import');
}

function testLegacyMigration() {
    memory.clear();
    global.document = {
        cookie: `euarne_navi_search_shortcuts=${encodeURIComponent(JSON.stringify({ google: true }))}`,
    };
    const migrated = Navi.load();
    assert.ok(migrated, 'expected a migrated config');
    assert.strictEqual(migrated.services[1].show, true);
    assert.ok(memory.has(Navi.STORAGE_KEY), 'migration should persist the config');
    delete global.document;
    console.log('ok legacy shortcut cookie migration');
}

function testLocalizedNames() {
    const category = global.NAVI_DEFAULTS.links[0].categories[0];
    category.names = { en: 'Shopping', 'zh-TW': '購物', xx: 'nope' };
    category.links[0].names = { en: 'Taobao', 'zh-TW': '淘寶' };

    const config = Navi.defaults();
    assert.deepStrictEqual(config.sections[0].categories[0].names, { 'zh-TW': '購物', en: 'Shopping' });
    assert.deepStrictEqual(config.sections[0].categories[0].links[0].names, { 'zh-TW': '淘寶', en: 'Taobao' });

    Navi.save(config);
    const loaded = Navi.load();
    assert.deepStrictEqual(loaded.sections[0].categories[0].links[0].names, { 'zh-TW': '淘寶', en: 'Taobao' });

    const plain = Navi.normalize({ sections: [{ categories: [{ name: 'x', links: [{ name: 'y', url: 'https://example.com/' }] }] }], services: [] });
    assert.strictEqual(plain.config.sections[0].categories[0].links[0].names, null);
    console.log('ok localized names survive the config round trip');
}

function testClear() {
    Navi.save(Navi.defaults());
    assert.ok(Navi.load());
    Navi.clear();
    assert.strictEqual(memory.has(Navi.STORAGE_KEY), false);
    console.log('ok clear');
}

testDefaults();
testRoundTrip();
testNormalizeDropsInvalid();
testVersionGuard();
testJson();
testLegacyMigration();
testLocalizedNames();
testClear();

console.log('\nall navi-config checks passed');

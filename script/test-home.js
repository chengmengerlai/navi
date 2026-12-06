#!/usr/bin/env node
// Tests for the home link wall: the static template is covered by the Jekyll
// render harness, this covers the client-side path in assets/js/home.js
// (renderLinksFromConfig), which rebuilds the same markup from a saved config.
//
//   node script/test-home.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'home.js'), 'utf8');

let checks = 0;

function check(condition, message) {
    checks += 1;
    if (!condition) throw new Error('FAILED: ' + message);
}

function equal(actual, expected, message) {
    check(actual === expected, message + ' (got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected) + ')');
}

/* --------------------------------------------------------------- fake DOM */

class FakeNode {
    constructor(tag) {
        this.tagName = tag;
        this.className = '';
        this.textContent = '';
        this.children = [];
        this.attributes = {};
    }

    appendChild(child) {
        this.children.push(child);
        return child;
    }

    setAttribute(name, value) {
        this.attributes[name] = String(value);
    }

    getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    }

    set innerHTML(value) {
        if (value === '') this.children = [];
        else throw new Error('innerHTML is only used to clear the container');
    }

    get innerHTML() {
        return '';
    }
}

function elementChildren(node) {
    return node.children.filter((child) => child.tagName !== '#text');
}

/* ------------------------------------------------------------- the loader */

// A jQuery-ish chain: every method returns itself, `.length` is 0 so the
// search-widget branches in home.js stay inert, and attribute/value reads
// return empty strings so the top-level badge code can run.
const chainMethods = {
    attr: () => '',
    val: () => '',
    text: () => '',
    data: () => '',
    offset: () => ({ top: 0 }),
    innerHeight: () => 0,
    scrollTop: () => 0
};
const jquery = new Proxy(function () { return jquery; }, {
    get(target, property) {
        if (property === 'length') return 0;
        if (property === 'then') return undefined;
        if (Object.prototype.hasOwnProperty.call(chainMethods, property)) return chainMethods[property];
        return () => jquery;
    },
    apply() {
        return jquery;
    }
});

const dayjsInstance = { fromNow: () => 'a moment ago' };
const dayjs = new Proxy(function () { return dayjsInstance; }, {
    get() {
        return () => dayjs;
    },
    apply() {
        return dayjsInstance;
    }
});

const FAVICONS = { 'www.taobao.com': 7, 'github.com': 12 };

function loadHome(lang, favicons) {
    const container = new FakeNode('div');
    const document = {
        hidden: false,
        cookie: '',
        getElementById(id) {
            return id === 'navi-links' ? container : null;
        },
        createElement(tag) {
            return new FakeNode(tag);
        },
        createTextNode(text) {
            const node = new FakeNode('#text');
            node.textContent = text;
            return node;
        }
    };
    const context = {
        console,
        document,
        $: jquery,
        jQuery: jquery,
        dayjs,
        dayjs_plugin_relativeTime: {},
        Cookies: { get: () => '', set: () => {}, remove: () => {} },
        location: { protocol: 'https:', hostname: 'navi.euarne.com' },
        setInterval: () => 0,
        setTimeout: () => 0,
        NAVI_FAVICONS: favicons === undefined ? FAVICONS : favicons,
        SITE_LANG: { code: lang, dayjs: 'en' },
        SITE_I18N: { search: { placeholder: 'Search', empty: 'Empty' } }
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(SOURCE, context, { filename: 'home.js' });
    return { context, container };
}

const CONFIG = {
    sections: [
        {
            categories: [
                {
                    name: '购物',
                    names: { en: 'Shopping' },
                    links: [
                        { name: '淘宝', names: { en: 'Taobao' }, url: 'https://www.taobao.com/', style: 'orange' },
                        { name: 'Amazon', url: 'https://www.amazon.cn/', icon: 'amazon yellow' }
                    ]
                },
                { name: '空分类', links: [] },
                { name: '全隐藏', links: [{ name: 'x', url: 'https://x.test/', show: false }] }
            ]
        },
        {
            categories: [
                {
                    name: '工具',
                    names: { en: 'Tools' },
                    links: [
                        { name: 'GitHub', url: 'https://github.com/' },
                        { name: 'Gmail', url: 'https://mail.google.com/' }
                    ]
                }
            ]
        },
        { categories: [{ name: '整段隐藏', links: [{ name: 'y', url: 'https://y.test/', show: false }] }] }
    ]
};

function tilesOf(section) {
    const group = elementChildren(section)[0];
    return {
        title: elementChildren(group)[0],
        tiles: elementChildren(elementChildren(group)[1])
    };
}

/* ------------------------------------------------------------------ tests */

console.log('home: category groups');
{
    const zh = loadHome('zh');
    zh.context.renderLinksFromConfig(CONFIG);
    const sections = elementChildren(zh.container);
    equal(sections.length, 2, 'one section per visible data section');
    check(sections.every((node) => node.className === 'navi-link-section'), 'section class');
    equal(elementChildren(zh.container)[0].tagName, 'section', 'sections are <section>');

    const first = tilesOf(sections[0]);
    equal(first.title.tagName, 'h2', 'group title is an h2');
    equal(first.title.className, 'navi-link-group-title', 'group title class');
    equal(first.title.textContent, '购物', 'zh uses the base name');

    const second = tilesOf(sections[1]);
    equal(second.title.textContent, '工具', 'second section keeps its category');
}

console.log('home: tile markup');
{
    const { context, container } = loadHome('en');
    context.renderLinksFromConfig(CONFIG);

    const sections = elementChildren(container);
    const { title, tiles } = tilesOf(sections[0]);
    equal(title.textContent, 'Shopping', 'group title is localized');
    equal(tiles.length, 2, 'one tile per visible link');
    check(tiles.every((tile) => tile.tagName === 'a'), 'tiles are anchors');
    check(tiles.every((tile) => tile.className === 'navi-link-tile'), 'tiles share one class');
    check(tiles.every((tile) => tile.className.indexOf('label') === -1), 'no Fomantic label class');
    check(tiles.every((tile) => tile.className.indexOf('orange') === -1), 'style: no colour class');

    equal(tiles[0].href, 'https://www.taobao.com/', 'tile href comes from the config');
    equal(tiles[0].target, '_blank', 'tiles open in a new tab');
    equal(tiles[0].rel, 'noopener noreferrer', 'tiles are opener-safe');

    const icon = elementChildren(tiles[0])[0];
    equal(icon.tagName, 'span', 'icon is a <span>');
    equal(icon.className, 'navi-tile-icon fav-7', 'sprite cell class from the map');
    equal(icon.textContent, '', 'sprite icon has no text');

    const name = elementChildren(tiles[0])[1];
    equal(name.className, 'navi-tile-name', 'name class');
    equal(name.textContent, 'Taobao', 'name is localized');

    // www.amazon.cn is not in the map: first letter fallback
    const fallback = elementChildren(tiles[1])[0];
    equal(fallback.className, 'navi-tile-icon navi-tile-icon--letter', 'letter fallback class');
    equal(fallback.textContent, 'A', 'letter fallback is the first character');
    equal(elementChildren(tiles[1])[1].textContent, 'Amazon', 'fallback tile keeps its name');
}

console.log('home: favicon host matching');
{
    const { context } = loadHome('en', { 'example.com': 3 });
    const cell = (url) => context.faviconCell(url);
    equal(cell('https://Example.COM/'), 3, 'host is matched case-insensitively');
    equal(cell('https://example.com/path?q=1'), 3, 'query strings do not break the match');
    equal(cell('https://www.example.com/'), null, 'subdomains are not matched to the parent');
    equal(cell('http://example.com/'), 3, 'plain http is matched too');
    equal(cell(''), null, 'empty url has no cell');
    equal(cell(null), null, 'null url has no cell');
    equal(cell('/relative/path'), null, 'relative urls have no cell');

    const none = loadHome('en', null);
    equal(none.context.faviconCell('https://example.com/'), null, 'missing map falls back to letters');
}

console.log('home: re-render clears the old wall');
{
    const { context, container } = loadHome('en');
    context.renderLinksFromConfig(CONFIG);
    context.renderLinksFromConfig(CONFIG);
    equal(elementChildren(container).length, 2, 'no duplicated sections after a re-render');
    context.renderLinksFromConfig({ sections: [] });
    equal(elementChildren(container).length, 0, 'empty config clears the wall');
}

console.log('');
console.log('home: ' + checks + ' checks passed');

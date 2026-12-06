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

function textNodes(node) {
    return node.children.filter((child) => child.tagName === '#text');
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
    get(target, property) {
        if (property === 'locale' || property === 'extend') return () => dayjs;
        return () => dayjs;
    },
    apply() {
        return dayjsInstance;
    }
});

function loadHome(lang) {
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
                        { name: 'Gmail', url: 'https://mail.google.com/', icon: 'gmail' },
                        { name: 'GitHub', url: 'https://github.com/' }
                    ]
                }
            ]
        },
        { categories: [{ name: '整段隐藏', links: [{ name: 'y', url: 'https://y.test/', show: false }] }] }
    ]
};

/* ------------------------------------------------------------------ tests */

console.log('home: localized names');
{
    const zh = loadHome('zh');
    zh.context.renderLinksFromConfig(CONFIG);
    const sections = elementChildren(zh.container);
    equal(sections.length, 2, 'one section per visible data section');
    const firstGroups = elementChildren(elementChildren(sections[0])[0]);
    equal(firstGroups.length, 1, 'empty and fully-hidden categories are dropped');
    equal(elementChildren(firstGroups[0])[0].textContent, '购物', 'zh uses the base name');
    const secondGroups = elementChildren(elementChildren(sections[1])[0]);
    equal(elementChildren(secondGroups[0])[0].textContent, '工具', 'zh keeps the second section');
}

console.log('home: link wall markup');
{
    const { context, container } = loadHome('en');
    context.renderLinksFromConfig(CONFIG);

    const sections = elementChildren(container);
    equal(sections.length, 2, 'sections with only hidden links are dropped');
    check(sections.every((node) => node.className === 'navi-link-section'), 'section class');
    check(container.children[0].tagName === 'section', 'sections are <section>');

    const grid = elementChildren(sections[0])[0];
    equal(grid.className, 'navi-link-grid', 'grid class');
    const groups = elementChildren(grid);
    equal(groups.length, 1, 'empty and fully-hidden categories are dropped');
    equal(groups[0].className, 'navi-link-group', 'group class');

    const title = elementChildren(groups[0])[0];
    equal(title.tagName, 'h2', 'group title is an h2');
    equal(title.className, 'navi-link-group-title', 'group title class');
    equal(title.textContent, 'Shopping', 'group title is localized');

    const chips = elementChildren(elementChildren(groups[0])[1]);
    equal(chips.length, 2, 'one chip per visible link');
    check(chips.every((chip) => chip.tagName === 'a'), 'chips are anchors');
    check(chips.every((chip) => chip.className === 'navi-link-chip'), 'chips share one class');
    check(chips.every((chip) => chip.className.indexOf('label') === -1), 'no Fomantic label class');
    check(chips.every((chip) => chip.className.indexOf('orange') === -1), 'style: no colour class');

    equal(chips[0].href, 'https://www.taobao.com/', 'chip href comes from the config');

    equal(chips[0].target, '_blank', 'chips open in a new tab');
    equal(chips[0].rel, 'noopener noreferrer', 'chips are opener-safe');
    equal(textNodes(chips[0]).map((node) => node.textContent).join(''), 'Taobao', 'chip text is localized');
    equal(elementChildren(chips[0]).length, 0, 'a link without icon has no icon node');

    const icon = elementChildren(chips[1])[0];
    equal(icon.tagName, 'i', 'icon is an <i>');
    equal(icon.className, 'amazon yellow icon', 'icon classes come straight from the data');
    equal(textNodes(chips[1]).map((node) => node.textContent).join(''), 'Amazon', 'icon chips keep their text');

    const secondGrid = elementChildren(sections[1])[0];
    equal(elementChildren(elementChildren(secondGrid)[0])[0].textContent, 'Tools', 'second section keeps its title');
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

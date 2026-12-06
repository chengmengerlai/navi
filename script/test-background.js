#!/usr/bin/env node
// Tests for the optional random background (assets/js/background.js).
//
// The pool of Wallhaven URLs is baked into the page at build time; this covers
// what the browser does with it: the localStorage state, the once-a-day
// rotation, the one-a-minute refresh and the failure paths.
//
//   node script/test-background.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'background.js'), 'utf8');
const KEY = 'euarne_navi_background';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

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
        this.hidden = false;
        this.disabled = false;
        this.textContent = '';
        this.attributes = {};
        this.listeners = {};
        this.classes = new Set();
        this.parentNode = null;
        this.classList = {
            add: (name) => this.classes.add(name),
            remove: (name) => this.classes.delete(name),
            contains: (name) => this.classes.has(name)
        };
        this.style = {
            props: {},
            setProperty: (name, value) => { this.style.props[name] = value; },
            removeProperty: (name) => { delete this.style.props[name]; }
        };
    }

    setAttribute(name, value) {
        this.attributes[name] = String(value);
    }

    getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    }

    addEventListener(type, handler) {
        (this.listeners[type] = this.listeners[type] || []).push(handler);
    }

    fire(type, event) {
        (this.listeners[type] || []).forEach((handler) => handler(event || { preventDefault() {} }));
    }

    removeChild(child) {
        this.removed = child;
        return child;
    }
}

const POOL = [
    { url: 'https://w.wallhaven.cc/full/aa/wallhaven-aaaaaa.jpg', color: '#101010' },
    { url: 'https://w.wallhaven.cc/full/bb/wallhaven-bbbbbb.jpg', color: '#202020' }
];

function load(options) {
    options = options || {};
    const nodes = {
        'navi-background': new FakeNode('div'),
        'navi-background-toggle': new FakeNode('button'),
        'navi-background-help': new FakeNode('button'),
        'navi-background-refresh': new FakeNode('button'),
        'navi-background-count': new FakeNode('span')
    };
    const masthead = new FakeNode('div');
    const store = new Map();
    if (options.stored !== undefined) store.set(KEY, options.stored);
    const images = [];
    const timers = new Map();
    const clock = { now: options.now === undefined ? 1700000000000 : options.now };
    const random = { value: options.random === undefined ? 0 : options.random };

    const localStorage = {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => {
            if (options.storageThrows) throw new Error('QuotaExceededError');
            store.set(key, String(value));
        }
    };

    class FakeImage {
        set src(value) {
            this._src = value;
            images.push(value);
            if (options.imageFails) {
                if (this.onerror) this.onerror();
                return;
            }
            if (this.onload) this.onload();
        }
        get src() {
            return this._src;
        }
    }

    const document = {
        getElementById: (id) => nodes[id] || null,
        querySelector: (selector) => (selector === '.ui.inverted.masthead.segment' ? masthead : null),
        addEventListener: (type, handler) => { (document.listeners[type] = document.listeners[type] || []).push(handler); },
        listeners: {}
    };

    const fakeMath = Object.create(Math);
    fakeMath.random = () => random.value;

    const context = {
        console,
        document,
        Date: { now: () => clock.now },
        Math: fakeMath,
        JSON,
        Array,
        Number,
        String,
        setInterval: (handler) => {
            const id = timers.size + 1;
            timers.set(id, handler);
            return id;
        },
        clearInterval: (id) => timers.delete(id),
        Image: FakeImage,
        localStorage,
        NAVI_BACKGROUNDS: options.pool === undefined ? POOL : options.pool
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(SOURCE, context, { filename: 'background.js' });

    return {
        nodes,
        masthead,
        store,
        images,
        clock,
        random,
        document,
        state: () => (store.has(KEY) ? JSON.parse(store.get(KEY)) : null),
        advance(ms) {
            clock.now += ms;
            Array.from(timers.values()).forEach((handler) => handler());
        }
    };
}

/* ------------------------------------------------------------------ tests */

console.log('background: the control');

{
    const page = load();
    equal(page.nodes['navi-background'].hidden, false, 'the control is revealed when a pool exists');
    equal(page.nodes['navi-background-toggle'].getAttribute('aria-pressed'), 'false', 'off by default');
    equal(page.nodes['navi-background-refresh'].hidden, true, 'no refresh button while off');
    equal(page.masthead.classes.has('navi-background-on'), false, 'nothing painted while off');
    equal(page.images.length, 0, 'no image request before the visitor opts in');
}

{
    const empty = new FakeNode('div');
    empty.parentNode = new FakeNode('body');
    const context = {
        console,
        document: {
            getElementById: (id) => (id === 'navi-background' ? empty : null),
            querySelector: () => new FakeNode('div'),
            addEventListener: () => {}
        },
        Image: function () {},
        localStorage: { getItem: () => null, setItem: () => {} },
        NAVI_BACKGROUNDS: []
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(SOURCE, context, { filename: 'background.js' });
    check(empty.parentNode.removed === empty, 'an empty pool removes the control');
}

console.log('background: switching on and off');

{
    const page = load();
    page.nodes['navi-background-toggle'].fire('click');
    equal(page.state().on, true, 'state persisted as on');
    equal(page.state().url, POOL[0].url, 'a picture from the pool is stored');
    equal(page.masthead.classes.has('navi-background-on'), true, 'the masthead switches the layer on');
    equal(page.masthead.style.props['--navi-background-image'], 'url("' + POOL[0].url + '")', 'the image is passed via a custom property');
    equal(page.masthead.style.props['--navi-background-color'], '#101010', 'the dominant colour tints the masthead');
    equal(page.nodes['navi-background-refresh'].hidden, false, 'the refresh button appears');
    equal(page.nodes['navi-background-toggle'].getAttribute('aria-pressed'), 'true', 'aria-pressed follows the state');

    page.nodes['navi-background-toggle'].fire('click');
    equal(page.state().on, false, 'switching off is persisted');
    equal(page.state().url, POOL[0].url, 'the picture is kept for next time');
    equal(page.masthead.classes.has('navi-background-on'), false, 'the layer is removed');
    equal(page.masthead.style.props['--navi-background-image'], undefined, 'the custom property is cleared');
    equal(page.nodes['navi-background-refresh'].hidden, true, 'the refresh button disappears');

    page.nodes['navi-background-toggle'].fire('click');
    equal(page.state().on, true, 'switching back on re-enables it');
    equal(page.state().url, POOL[0].url, 'and restores the same picture instead of drawing a new one');
}

console.log('background: restoring a visit');

{
    const now = 1700000000000;
    const page = load({
        now,
        stored: JSON.stringify({ on: true, url: POOL[1].url, color: '#202020', pickedAt: now - 2 * HOUR, refreshedAt: now - 2 * HOUR })
    });
    equal(page.masthead.classes.has('navi-background-on'), true, 'a recent picture is restored');
    equal(page.masthead.style.props['--navi-background-image'], 'url("' + POOL[1].url + '")', 'the same picture comes back');
    equal(page.images.length, 0, 'restoring does not re-download the picture');
}

{
    const now = 1700000000000;
    const page = load({
        now,
        stored: JSON.stringify({ on: true, url: POOL[0].url, color: '#101010', pickedAt: now - 40 * DAY, refreshedAt: now - 40 * DAY })
    });
    equal(page.images.length, 0, 'a picture is never rotated by age');
    equal(page.state().url, POOL[0].url, 'even a very old one stays until the visitor asks for another');
    equal(page.masthead.style.props['--navi-background-image'], 'url("' + POOL[0].url + '")', 'and it is painted');
}

console.log('background: the refresh button');

{
    const now = 1700000000000;
    const page = load({
        now,
        stored: JSON.stringify({ on: true, url: POOL[0].url, color: '#101010', pickedAt: now - HOUR, refreshedAt: now - HOUR })
    });
    page.nodes['navi-background-refresh'].fire('click');
    equal(page.images.length, 1, 'the refresh loads another picture');
    equal(page.state().url, POOL[1].url, 'and stores it');
    equal(page.state().refreshedAt, now, 'the cooldown starts now');
    equal(page.nodes['navi-background-refresh'].disabled, true, 'the button is disabled during the cooldown');
    equal(page.nodes['navi-background-count'].textContent, '60', 'the countdown starts at a minute');

    page.nodes['navi-background-refresh'].fire('click');
    equal(page.images.length, 1, 'a second click inside the cooldown does nothing');

    page.advance(30 * 1000);
    equal(page.nodes['navi-background-count'].textContent, '30', 'the countdown ticks down');
    equal(page.nodes['navi-background-refresh'].disabled, true, 'still cooling down');

    page.advance(31 * 1000);
    equal(page.nodes['navi-background-refresh'].disabled, false, 'the button comes back after a minute');
    equal(page.nodes['navi-background-count'].textContent, '', 'the countdown is cleared');

    page.nodes['navi-background-refresh'].fire('click');
    equal(page.images.length, 2, 'and a refresh is allowed again');
}

{
    const now = 1700000000000;
    const page = load({
        now,
        stored: JSON.stringify({ on: true, url: POOL[0].url, color: '#101010', pickedAt: now - HOUR, refreshedAt: now - 20 * 1000 })
    });
    equal(page.nodes['navi-background-refresh'].disabled, true, 'the cooldown survives a reload');
    equal(page.nodes['navi-background-count'].textContent, '40', 'and keeps counting');
}

{
    const page = load();
    page.nodes['navi-background-refresh'].fire('click');
    equal(page.images.length, 0, 'refresh does nothing while the feature is off');
}

console.log('background: picking');

{
    const page = load({ random: 0 });
    page.nodes['navi-background-toggle'].fire('click');
    equal(page.state().url, POOL[0].url, 'random 0 picks the first entry');
    page.nodes['navi-background-toggle'].fire('click');
    page.nodes['navi-background-toggle'].fire('click');
    equal(page.state().url, POOL[0].url, 'random 0 never repeats the previous picture');
}

console.log('background: failure paths');

{
    const page = load({ imageFails: true });
    page.nodes['navi-background-toggle'].fire('click');
    equal(page.images.length, 3, 'a broken URL is retried three times');
    equal(page.state().on, false, 'the feature is switched off when every attempt fails');
    equal(page.masthead.classes.has('navi-background-on'), false, 'the layer stays off');
    equal(page.nodes['navi-background-refresh'].hidden, true, 'and no refresh button is left behind');
}

{
    const page = load({ storageThrows: true });
    page.nodes['navi-background-toggle'].fire('click');
    equal(page.masthead.classes.has('navi-background-on'), true, 'a blocked localStorage still shows the picture');
    equal(page.state(), null, 'and simply persists nothing');
}

{
    const page = load({ stored: 'not json at all' });
    equal(page.nodes['navi-background-toggle'].getAttribute('aria-pressed'), 'false', 'broken state falls back to off');
    equal(page.masthead.classes.has('navi-background-on'), false, 'and paints nothing');
}

{
    const page = load({ stored: JSON.stringify({ on: true, url: '', color: '', pickedAt: 1, refreshedAt: 0 }) });
    equal(page.nodes['navi-background-toggle'].getAttribute('aria-pressed'), 'false', 'an "on" state without a picture is dropped');
}

console.log('background: the tooltip');

{
    const page = load();
    const help = page.nodes['navi-background-help'];
    help.fire('mouseenter');
    equal(page.nodes['navi-background'].classes.has('is-open'), true, 'hovering the ? opens the disclosure');
    equal(help.getAttribute('aria-expanded'), 'true', 'aria-expanded follows');
    help.fire('mouseleave');
    equal(page.nodes['navi-background'].classes.has('is-open'), false, 'leaving closes it');

    help.fire('click');
    equal(page.nodes['navi-background'].classes.has('is-open'), true, 'a tap opens it too (touch devices)');

    page.document.listeners.keydown.forEach((handler) => handler({ key: 'Escape' }));
    equal(page.nodes['navi-background'].classes.has('is-open'), false, 'Escape closes it');
}

console.log('background: ' + checks + ' checks passed');

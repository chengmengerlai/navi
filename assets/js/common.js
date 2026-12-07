// common.js

// Remember the language only when the visitor picks one (a click on the language
// switcher, or ?lang= on a legacy path). Automatic redirects deliberately do not
// write this cookie: otherwise one wrong guess would lock the visitor into that
// language for a year.
(function () {
    var NAME = 'euarne_navi_language';

    function store(code) {
        try {
            document.cookie = NAME + '=' + encodeURIComponent(code)
                + '; Max-Age=31536000; path=/; SameSite=Lax'
                + (location.protocol === 'https:' ? '; Secure' : '');
        } catch (error) {
            /* cookies are a convenience here; never break the page over them */
        }
    }

    document.addEventListener('click', function (event) {
        var node = event.target;
        while (node && node !== document) {
            if (node.tagName === 'A' && node.classList && node.classList.contains('language-link')) {
                var code = node.getAttribute('data-lang');
                if (code) store(code);
                return;
            }
            node = node.parentNode;
        }
    }, true);
}());

// ?debug=1 (with a value) on any page: print the signals the language redirect
// relies on, so a visitor can tell whether their browser reports the language
// they expect. A bare "?debug" without a value does nothing on purpose.
(function () {
    var requested = (location.search || '').match(/[?&]debug=([^&]*)/);
    if (!requested) return;
    var enabled;
    try {
        enabled = decodeURIComponent(requested[1]);
    } catch (error) {
        enabled = requested[1];
    }
    if (enabled === '' || enabled === '0' || enabled.toLowerCase() === 'false') return;
    try {
        function cookieValue() {
            try {
                var jar = document.cookie || '';
                var match = jar.match(/(?:^|;\s*)euarne_navi_language=([^;]*)/);
                if (!match) {
                    // the name before it was renamed; read it until it expires
                    match = jar.match(/(?:^|;\s*)euarne_navi_lang=([^;]*)/);
                }
                return match ? decodeURIComponent(match[1]) : '(none)';
            } catch (error) {
                return '(unreadable)';
            }
        }
        function locale() {
            try {
                return Intl.DateTimeFormat().resolvedOptions().locale;
            } catch (error) {
                return '(unknown)';
            }
        }
        // Same rules as the redirect page; keep them in sync with
        // _includes/language_redirect.html (display only, it never navigates).
        function resolveTag(tag) {
            var map = window.NAVI_LANGS || {};
            var value = String(tag || '').toLowerCase();
            if (!value || value === '*') return '';
            if (value.indexOf('zh') === 0) {
                return /hant|tw|hk|mo/.test(value) ? (map['zh-tw'] || '') : (map.zh || '');
            }
            return map[value] || map[value.split('-')[0]] || '';
        }
        function browserLanguages() {
            var list = [];
            function add(value) {
                if (value && list.indexOf(value) === -1) list.push(String(value));
            }
            try {
                var nav = navigator || {};
                if (nav.languages && nav.languages.length) {
                    for (var i = 0; i < nav.languages.length; i++) add(nav.languages[i]);
                }
                add(nav.language);
                add(nav.userLanguage);
                add(nav.browserLanguage);
                add(nav.systemLanguage);
            } catch (error) {
                /* ignore */
            }
            add(locale());
            return list;
        }
        function wouldGo() {
            var map = window.NAVI_LANGS || {};
            var target = resolveTag(cookieValue());
            var list = browserLanguages();
            for (var i = 0; i < list.length && !target; i++) {
                target = resolveTag(list[i]);
            }
            return target || map.en || '/en';
        }
        var lines = [
            'navigator.languages : ' + JSON.stringify(navigator.languages || null),
            'navigator.language  : ' + (navigator.language || ''),
            'Intl locale         : ' + locale(),
            'euarne_navi_language: ' + cookieValue(),
            'current page lang   : ' + ((window.SITE_LANG && window.SITE_LANG.code) || '(unknown)'),
            'would go to         : ' + wouldGo() + '/  (what "/" picks)',
            'build               : ' + (window.SITE_BUILD || '(unknown)'),
            '',
            'pick a language in the switcher to remember it; "/?lang=auto" forgets it'
        ];
        var panel = document.createElement('pre');
        panel.setAttribute('data-navi-debug', '');
        panel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;margin:0;'
            + 'padding:.75em 1em;background:#111;color:#eee;font:12px/1.6 monospace;'
            + 'white-space:pre-wrap;text-align:left;';
        panel.textContent = lines.join('\n');
        function mount() {
            (document.body || document.documentElement).appendChild(panel);
        }
        if (document.body) {
            mount();
        } else {
            document.addEventListener('DOMContentLoaded', mount);
        }
    } catch (error) {
        /* diagnostics must never break the page */
    }
}());

// menu
$(document).ready(function () {
    // fix menu when passed
    $('.masthead').visibility({
        once: false,
        onBottomPassed: function () {
            $('.fixed.menu').transition('fade in');
        },
        onBottomPassedReverse: function () {
            $('.fixed.menu').transition('fade out');
        }
    });
    // create sidebar and attach to menu open
    $('.ui.sidebar').sidebar({
        // the mobile language list is collapsed by default; closing the sidebar
        // puts it back, so reopening it looks the same as the first time
        onHidden: function () {
            $('.language-switch-mobile').each(function () {
                this.open = false;
            });
        }
    }).sidebar('attach events', '.toc.item');
    // language switcher
    $('.language-switch').dropdown({ on: 'click' });
});

// masthead background: images/backgrounds/1-16.jpg, styled by masthead.css
$('.ui.inverted.masthead.segment').addClass(`bg${Math.floor(Math.random() * 16) + 1}`).removeClass('zoomed');

// footer counters (data comes from /api/analytics, see api/analytics.js)
var analyticsAPI = $('meta[name=analytics_api]').attr('content') || '/api/analytics';
function loadFooterCounters() {
    $.getJSON(analyticsAPI, { type: 'summary' }).done(function (data) {
        $('#today-visits').text(data.today.sessions);
        $('#today-actions').text(data.today.views);
        $('#yesterday-visits').text(data.yesterday.sessions);
        $('#yesterday-actions').text(data.yesterday.views);
    }).fail(function () {
        $('#today-visits, #today-actions, #yesterday-visits, #yesterday-actions').text('—');
    });
}
loadFooterCounters();
setInterval(function () {
    if (!document.hidden) {
        loadFooterCounters();
    };
}, 60000);

// common.js

// Remember the language only when the visitor picks one (a click on the language
// switcher, or ?lang= on a legacy path). Automatic redirects deliberately do not
// write this cookie: otherwise one wrong guess would lock the visitor into that
// language for a year.
(function () {
    var NAME = 'euarne_navi_lang';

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

// ?debug on any page: print the signals the language redirect relies on, so a
// visitor can tell whether their browser reports the language they expect.
(function () {
    if (!/[?&]debug(=|&|$)/.test(location.search || '')) return;
    try {
        function cookieValue() {
            try {
                var match = (document.cookie || '').match(/(?:^|;\s*)euarne_navi_lang=([^;]*)/);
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
        var lines = [
            'navigator.languages : ' + JSON.stringify(navigator.languages || null),
            'navigator.language  : ' + (navigator.language || ''),
            'Intl locale         : ' + locale(),
            'euarne_navi_lang    : ' + cookieValue(),
            'current page lang   : ' + ((window.SITE_LANG && window.SITE_LANG.code) || '(unknown)'),
            '',
            'open https://navi.euarne.com/?debug=1 to see what "/" decides'
        ];
        var panel = document.createElement('pre');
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
    $('.ui.sidebar').sidebar('attach events', '.toc.item');
    // language switcher
    $('.language-switch').dropdown({ on: 'click' });
});

// masthead background
$('.ui.inverted.masthead.segment').addClass(`bg${Math.ceil(Math.random() * 14)}`).removeClass('zoomed');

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

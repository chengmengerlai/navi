// common.js

// Remember the language of this page, so the redirect at "/" (see
// _includes/language_redirect.html) sends the visitor back to it next time.
// The cookie is refreshed on every page load, which also repairs it when a
// language is added to or removed from _data/languages.yml.
(function () {
    var code = (window.SITE_LANG && window.SITE_LANG.code) || '';
    if (!code) return;
    var name = 'euarne_navi_lang';
    try {
        var parts = document.cookie.split(';');
        for (var i = 0; i < parts.length; i++) {
            var entry = parts[i].replace(/^\s+/, '');
            if (entry.indexOf(name + '=') === 0) {
                if (decodeURIComponent(entry.slice(name.length + 1)) === code) return;
            }
        }
        document.cookie = name + '=' + encodeURIComponent(code)
            + '; Max-Age=31536000; path=/; SameSite=Lax'
            + (location.protocol === 'https:' ? '; Secure' : '');
    } catch (error) {
        /* cookies are a convenience here; never break the page over them */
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

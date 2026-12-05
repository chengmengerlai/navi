// common.js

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

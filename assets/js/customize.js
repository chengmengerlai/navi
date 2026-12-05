// customize.js

var CUSTOMIZE_I18N = (window.SITE_I18N && window.SITE_I18N.customize) || {};
var CUSTOMIZE_TABLE = CUSTOMIZE_I18N.table || {};
var CUSTOMIZE_TOAST = CUSTOMIZE_I18N.toast || {};

function label(key, fallback) {
    return CUSTOMIZE_TABLE[key] || fallback;
}

function toastText(key, fallback, name) {
    return (CUSTOMIZE_TOAST[key] || fallback).replace('{name}', name);
}

var LABEL_SHOWN = label('shown', '显示');
var LABEL_HIDDEN = label('hidden', '隐藏');
var LABEL_MARK_HIDDEN = label('mark_hidden', '标记“隐藏”');
var LABEL_MARK_SHOWN = label('mark_shown', '标记“显示”');

function setJSONCookie(name, value) {
    Cookies.set(name, JSON.stringify(value), {
        expires: 365,
        domain: 'navi.euarne.com',
        secure: true
    });
};

function updateJSONCookie(name, key, value) {
    let shortcuts = JSON.parse(Cookies.get(name));
    shortcuts[key] = value;
    setJSONCookie(name, shortcuts);
};

// initialize cookie
if (Cookies.get('euarne_navi_search_shortcuts') === undefined || Cookies.get('euarne_navi_search_shortcuts') === '') {
    let shortcuts = {};
    $('.ui.button.shortcut-toggle-show').each(function () {
        shortcuts[$(this).data('search-service-id')] = $(this).data('show');
    });
    setJSONCookie('euarne_navi_search_shortcuts', shortcuts);
} else {
    let shortcuts = JSON.parse(Cookies.get('euarne_navi_search_shortcuts'));
    $('.shortcut').each(function () {
        if (shortcuts[$(this).attr('id')]) {
            $(`#${$(this).attr('id')} .shortcut-visibility`).addClass('active').text(LABEL_SHOWN);
            $(`#${$(this).attr('id')} .shortcut-toggle-show`).data('show', true);
            $(`#${$(this).attr('id')} .shortcut-toggle-show`).addClass('grey').attr({
                'data-show': 'false',
                'data-tooltip': LABEL_MARK_HIDDEN
            });
            $(`#${$(this).attr('id')} .shortcut-toggle-show .icon`).removeClass('slash');
        } else {
            $(`#${$(this).attr('id')} .shortcut-visibility`).removeClass('active').text(LABEL_HIDDEN);
            $(`#${$(this).attr('id')} .shortcut-toggle-show`).data('show', false);
            $(`#${$(this).attr('id')} .shortcut-toggle-show`).removeClass('grey').attr({
                'data-show': 'false',
                'data-tooltip': LABEL_MARK_SHOWN
            });
            $(`#${$(this).attr('id')} .shortcut-toggle-show .icon`).addClass('slash');
        };
    });
};

// shortcut toggle button
$('.ui.button.shortcut-toggle-show').each(function () {
    $(this).click(function () {
        let name = $(`#${$(this).data('search-service-id')} .shortcut-preview`).data('tooltip');
        if ($(this).data('show')) {
            $(this).data('show', false);
            $(this).removeClass('grey').attr({
                'data-show': 'false',
                'data-tooltip': LABEL_MARK_SHOWN
            });
            $(`#${$(this).data('search-service-id')} .shortcut-visibility`).removeClass('active').text(LABEL_HIDDEN);
            $(`#${$(this).data('search-service-id')} .shortcut-toggle-show .icon`).addClass('slash');
            updateJSONCookie('euarne_navi_search_shortcuts', $(this).data('search-service-id'), false);
            $('body').toast({
                class: 'success',
                showIcon: 'eye slash',
                title: toastText('hidden_title', '隐藏“{name}”', name),
                message: toastText('hidden_message', '已标记快捷搜索项“{name}”为“隐藏”', name)
            });
        } else {
            $(this).data('show', true);
            $(this).addClass('grey').attr({
                'data-show': 'true',
                'data-tooltip': LABEL_MARK_HIDDEN
            });
            $(`#${$(this).data('search-service-id')} .shortcut-visibility`).addClass('active').text(LABEL_SHOWN);
            $(`#${$(this).data('search-service-id')} .shortcut-toggle-show .icon`).removeClass('slash');
            updateJSONCookie('euarne_navi_search_shortcuts', $(this).data('search-service-id'), true);
            $('body').toast({
                class: 'success',
                showIcon: 'eye',
                title: toastText('shown_title', '显示“{name}”', name),
                message: toastText('shown_message', '已标记快捷搜索项“{name}”为“显示”', name)
            });
        };
    });
});

// reset button
$('#reset-cookie').click(function () {
    Cookies.remove('euarne_navi_search_shortcuts', {
        domain: 'navi.euarne.com'
    });
    location.reload(true);
});

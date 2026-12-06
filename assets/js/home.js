// home.js

var SEARCH_I18N = (window.SITE_I18N && window.SITE_I18N.search) || {};
var SEARCH_PLACEHOLDER = SEARCH_I18N.placeholder || '立即搜索';
var SEARCH_EMPTY = SEARCH_I18N.empty || '请输入搜索内容';

// ------------------------------------------------- client-side configuration
// Language of the current page, e.g. "zh" (default), "zh-TW", "en", "ja", ...
var LANG = (window.SITE_LANG && window.SITE_LANG.code) || 'zh';
var DAYJS_LOCALE = (window.SITE_LANG && window.SITE_LANG.dayjs) || 'en';
var UPDATED_LABEL = (window.SITE_I18N && window.SITE_I18N.updated) || '更新于';

// Built-in entries carry a "names" map of translations; "name" itself is
// Simplified Chinese, so zh never consults the map.
function displayName(item) {
    if (!item) return '';
    var names = item.names || {};
    if (LANG === 'zh') return item.name || names.en || '';
    return names[LANG] || names.en || item.name || '';
}

function displayService(service) {
    var map = (window.SITE_I18N && window.SITE_I18N.services) || {};
    if (LANG === 'zh') return service.name || '';
    return map[service.id] || service.name_en || service.name || '';
}

function makeElement(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
}

// Sprite cell for a link's host, or null when the host has no icon (the tile
// then shows its first letter). The map is generated with the sprite by
// script/build-favicons.py and injected as window.NAVI_FAVICONS.
function faviconCell(url) {
    var map = window.NAVI_FAVICONS || {};
    var match = /^https?:\/\/([^/?#]+)/i.exec(url || '');
    if (!match) return null;
    var host = match[1].toLowerCase();
    return Object.prototype.hasOwnProperty.call(map, host) ? map[host] : null;
}

function firstLetter(text) {
    var characters = Array.from ? Array.from(text || '') : [];
    return characters.length ? characters[0] : '';
}

function renderLinksFromConfig(config) {
    var container = document.getElementById('navi-links');
    if (!container) return;
    container.innerHTML = '';
    config.sections.forEach(function (section) {
        var categories = section.categories.filter(function (category) {
            return category.links.some(function (link) { return link.show !== false; });
        });
        if (!categories.length) return;
        var sectionNode = makeElement('section', 'navi-link-section');
        categories.forEach(function (category) {
            var group = makeElement('div', 'navi-link-group');
            group.appendChild(makeElement('h2', 'navi-link-group-title', displayName(category)));
            var tiles = makeElement('div', 'navi-link-tiles');
            category.links.forEach(function (link) {
                if (link.show === false) return;
                var name = displayName(link);
                // Same markup as _includes/home_page.html: sprite icon when the
                // host is in the map, first letter otherwise. No colour classes.
                var tile = makeElement('a', 'navi-link-tile');
                tile.href = link.url;
                tile.target = '_blank';
                tile.rel = 'noopener noreferrer';
                var cell = faviconCell(link.url);
                if (cell === null) {
                    tile.appendChild(makeElement('span', 'navi-tile-icon navi-tile-icon--letter', firstLetter(name)));
                } else {
                    tile.appendChild(makeElement('span', 'navi-tile-icon fav-' + cell));
                }
                tile.appendChild(makeElement('span', 'navi-tile-name', name));
                tiles.appendChild(tile);
            });
            group.appendChild(tiles);
            sectionNode.appendChild(group);
        });
        container.appendChild(sectionNode);
    });
}

function renderServicesFromConfig(config) {
    var select = document.getElementById('search-services');
    var shortcuts = document.getElementById('search-shortcuts');
    if (!select || !shortcuts) return;
    var previous = select.value;
    select.innerHTML = '';
    shortcuts.innerHTML = '';
    config.services.forEach(function (service) {
        var option = document.createElement('option');
        option.id = service.id;
        option.value = service.id;
        option.setAttribute('data-url', service.url);
        if (service.transcode && service.transcode.from) {
            option.setAttribute('data-transcode', 'true');
            option.setAttribute('data-transcode-from', service.transcode.from);
            option.setAttribute('data-transcode-to', service.transcode.to || '');
        } else {
            option.setAttribute('data-transcode', 'false');
        }
        option.textContent = displayService(service);
        select.appendChild(option);

        if (service.show) {
            var chip = makeElement('a', 'ui ' + (service.style || 'black') + ' label');
            chip.setAttribute('data-search-service-id', service.id);
            chip.setAttribute('data-tooltip', displayService(service));
            chip.setAttribute('data-variation', 'mini basic');
            chip.setAttribute('data-position', 'top center');
            chip.setAttribute('data-inverted', '');
            if (service.icon) chip.appendChild(makeElement('i', service.icon + ' fitted icon'));
            shortcuts.appendChild(chip);
        }
    });
    var stillThere = Array.prototype.some.call(select.options, function (item) { return item.value === previous; });
    if (previous && stillThere) select.value = previous;
}

var naviConfig = window.NaviConfig ? window.NaviConfig.load() : null;
if (naviConfig) {
    renderLinksFromConfig(naviConfig);
    renderServicesFromConfig(naviConfig);
}

// GitHub
function updateGitHub(repository) {
    $('#github-watch img').attr('src', `https://img.shields.io/github/watchers/${repository}.svg?style=social&label=Watch`);
    $('#github-star img').attr('src', `https://img.shields.io/github/stars/${repository}.svg?style=social&label=Star`);
    $('#github-fork img').attr('src', `https://img.shields.io/github/forks/${repository}.svg?style=social&label=Fork`);
};
var repository = $('meta[name=repository]').attr('content');
updateGitHub(repository);
setInterval(function () {
    if (!document.hidden) {
        updateGitHub(repository);
    };
}, 60000);

// version
dayjs.locale(DAYJS_LOCALE);
dayjs.extend(window.dayjs_plugin_relativeTime);
function updateVersion(timestamp) {
    $('#version img').attr('src', `https://img.shields.io/badge/${encodeURIComponent(UPDATED_LABEL)}-${encodeURIComponent(dayjs(timestamp).fromNow())}-brightgreen.svg`);
};
var updateAt = $('meta[name=updated_at]').attr('content');
updateVersion(updateAt);
setInterval(function () {
    if (!document.hidden) {
        updateVersion(updateAt);
    };
}, 60000);

// search
var hasSearchServices = $('#search-services option').length > 0;
if (hasSearchServices) {
    $('#search-services').dropdown();
}

var SEARCH_COOKIE = 'euarne_navi_previous_used_search_service';
// It used to be byr_navi_previous_used_search_service; keep reading that name
// until it expires so the rename does not reset everybody's last engine.
var LEGACY_SEARCH_COOKIE = 'byr_navi_previous_used_search_service';

function readSearchCookie() {
    var value = Cookies.get(SEARCH_COOKIE);
    if (value) return value;
    var legacy = Cookies.get(LEGACY_SEARCH_COOKIE);
    if (legacy) {
        setCookie(SEARCH_COOKIE, legacy);
        // setCookie() may have stored the old name on the domain, so clear both
        Cookies.remove(LEGACY_SEARCH_COOKIE, { path: '/' });
        if (location.hostname === 'navi.euarne.com') {
            Cookies.remove(LEGACY_SEARCH_COOKIE, { path: '/', domain: 'navi.euarne.com' });
        }
        return legacy;
    }
    return undefined;
}

function updateDropdown() {
    $('#search-services').dropdown('set selected', readSearchCookie());
};

function setCookie(name, value) {
    // Drop a legacy host-only cookie so the domain cookie below wins.
    document.cookie = name + '=; Max-Age=0; path=/';
    var options = {
        expires: 365,
        secure: location.protocol === 'https:'
    };
    if (location.hostname === 'navi.euarne.com') {
        options.domain = 'navi.euarne.com';
    }
    Cookies.set(name, value, options);
};

function redirect(service, query) {
    if (service.data('transcode')) {
        query = query.replace(new RegExp(service.data('transcode-from'), 'g'), service.data('transcode-to'));
    };
    window.open(`/search/?service=${encodeURIComponent(service.text())}&query=${query}&next=${encodeURIComponent(service.data('url').replace('{query}', query))}`, '_blank');
};

// initialize previous used search service
if (hasSearchServices) {
    var previousService = readSearchCookie();
    if (previousService === undefined || previousService === '' || $(`#${previousService}`).length === 0) {
        setCookie(SEARCH_COOKIE, $('#search-services').val());
    } else {
        updateDropdown();
    };
};

// search button
$('#search-button').click(function () {
    let service = $(`#${$('#search-services').val()}`);
    if (!service.length) return;
    let query = $('#search-query').val();
    query = encodeURIComponent(query);
    if (query) {
        setCookie(SEARCH_COOKIE, service.val());
        redirect(service, query);
    } else {
        $('#search-div').addClass('error');
        $('#search-query').attr('placeholder', SEARCH_EMPTY);
    };
});

// query input: click to select
$('#search-query').click(function () {
    $(this).select();
});

// query input: auto focus
$(document).ready(function () {
    $('#search-query').focus();
});

// query input: press return/enter to submit
$(window).keyup(function (event) {
    let windowTop = $(window).scrollTop();
    let windowHeight = $(window).innerHeight();
    let windowBottom = windowTop + windowHeight;
    let searchBoxTop = $('#search-div').offset().top;
    let searchBoxHeight = $('#search-div').innerHeight();
    let searchBoxBottom = searchBoxTop + searchBoxHeight;
    if (event.key === 'Enter' && searchBoxBottom > windowTop && searchBoxTop < windowBottom) {
        let service = $(`#${$('#search-services').val()}`);
        if (!service.length) return;
        let query = $('#search-query').val();
        query = encodeURIComponent(query);
        if (query) {
            if ($('#search-query:focus').length > 0) {
                setCookie(SEARCH_COOKIE, service.val());
                redirect(service, query);
            } else {
                $('#search-query').focus().select();
            };
        } else {
            $('#search-div').addClass('error');
            $('#search-query').attr('placeholder', SEARCH_EMPTY).focus();
        };
    };
});

// query input: input anything to restore
$('#search-query').keyup(function (event) {
    if (event.key) {
        if ($('#search-query').val()) {
            $('#search-div').removeClass('error');
            $('#search-query').attr('placeholder', SEARCH_PLACEHOLDER);
        };
    };
});

// shortcuts
$('#search-shortcuts .ui.label').each(function () {
    $(this).click(function () {
        let service = $(`#${$(this).data('search-service-id')}`);
        if (!service.length) return;
        let query = $('#search-query').val();
        query = encodeURIComponent(query);
        if (query) {
            setCookie(SEARCH_COOKIE, service.val());
            updateDropdown();
            redirect(service, query);
        } else {
            $('#search-div').addClass('error');
            $('#search-query').attr('placeholder', SEARCH_EMPTY);
        };
    });
});

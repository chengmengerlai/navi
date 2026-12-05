// customize.js — client-side editor for navigation links and search engines.
// The data model lives in navi-config.js; this file only renders UI and mutates it.

(function () {
    'use strict';

    var Navi = window.NaviConfig;
    if (!Navi) return;

    var I18N = (window.SITE_I18N && window.SITE_I18N.customize) || {};
    function t(key, fallback) {
        return I18N[key] || fallback;
    }

    // Language of the current page, e.g. "zh" (default), "zh-TW", "en", "ja", ...
    var LANG = (window.SITE_LANG && window.SITE_LANG.code) || 'zh';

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

    var $root = $('#navi-customize');
    if (!$root.length) return;

    var config = Navi.load() || Navi.defaults();

    // ---------------------------------------------------------------- helpers
    function notify(message) {
        $('body').toast({
            class: 'success',
            showIcon: 'check',
            message: message,
            displayTime: 2000
        });
    }

    function persist() {
        config = Navi.save(config);
        render();
        notify(t('saved', '已保存到浏览器'));
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    function button(icon, title, handler) {
        return $('<button type="button">')
            .addClass('ui icon button')
            .attr('title', title)
            .attr('aria-label', title)
            .append($('<i>').addClass(icon + ' icon'))
            .on('click', handler);
    }

    // Tables are wrapped in a scroll container so long URLs stay readable on
    // narrow screens without widening the page.
    function tableWrapper(table) {
        return $('<div class="navi-table-wrap">').append(table);
    }

    function actionButtons(index, list, extra) {
        var $wrap = $('<div class="ui mini icon buttons">');
        $wrap.append(button('arrow up', t('up', '上移'), function () {
            if (index <= 0) return;
            var item = list.splice(index, 1)[0];
            list.splice(index - 1, 0, item);
            persist();
        }));
        $wrap.append(button('arrow down', t('down', '下移'), function () {
            if (index >= list.length - 1) return;
            var item = list.splice(index, 1)[0];
            list.splice(index + 1, 0, item);
            persist();
        }));
        if (extra) $wrap.append(extra);
        return $wrap;
    }

    // --------------------------------------------------------------- toolbar
    function exportConfig() {
        var blob = new Blob([Navi.toJson(config)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = 'navi-config-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        notify(t('exported', '已导出配置文件'));
    }

    function importConfig(file) {
        var reader = new FileReader();
        reader.onload = function () {
            try {
                var result = Navi.fromJson(String(reader.result));
                config = Navi.save(result.config);
                render();
                if (result.dropped > 0) {
                    notify(t('import_partial', '已导入，忽略 {count} 条无效记录').replace('{count}', result.dropped));
                } else {
                    notify(t('imported', '已导入配置'));
                }
            } catch (error) {
                notify(t('import_failed', '导入失败：文件不是有效的配置 JSON'));
            }
        };
        reader.readAsText(file);
    }

    function resetConfig() {
        if (!window.confirm(t('reset_confirm', '确定恢复默认配置？当前自定义内容会丢失。'))) return;
        Navi.clear();
        config = Navi.defaults();
        render();
        notify(t('reset', '恢复默认'));
    }

    function toolbar() {
        var $bar = $('<div class="ui segment">');
        $bar.append($('<button type="button" class="ui primary button">')
            .text(t('export', '导出 JSON'))
            .on('click', exportConfig));

        var $file = $('<input type="file" accept="application/json,.json" hidden>').on('change', function () {
            if (this.files && this.files[0]) importConfig(this.files[0]);
            this.value = '';
        });
        $bar.append($('<label class="ui button">')
            .text(t('import', '导入 JSON'))
            .append($file));

        $bar.append($('<button type="button" class="ui negative basic button">')
            .text(t('reset', '恢复默认'))
            .on('click', resetConfig));

        return $bar;
    }

    // -------------------------------------------------------------- services
    // The label prompts show what the visitor sees. Renaming an entry replaces
    // its built-in translations, while leaving the name alone keeps them.
    function askLabels(item) {
        var shown = displayName(item);
        var name = window.prompt(t('prompt_name', '名称'), shown);
        if (name === null) return null;
        var currentEn = item.name_en || (item.names && item.names.en) || '';
        var nameEn = window.prompt(t('prompt_name_en', '英文名（可留空）'), currentEn);
        if (nameEn === null) return null;
        return {
            shown: shown,
            name: name.trim().slice(0, 60),
            nameEn: nameEn.trim().slice(0, 60)
        };
    }

    function applyLabels(item, labels) {
        if (labels.name !== labels.shown) {
            item.name = labels.name;
            item.name_en = labels.nameEn;
            delete item.names;
        } else if (labels.nameEn !== (item.name_en || '')) {
            item.name_en = labels.nameEn;
            if (item.names && labels.nameEn) item.names.en = labels.nameEn;
        }
    }

    function editService(service) {
        var labels = askLabels(service);
        if (!labels) return;
        var url = window.prompt(t('prompt_url', '链接地址（搜索链接可用 {query} 占位符）'), service.url);
        if (url === null) return;
        var clean = Navi.sanitizeUrl(url);
        if (!clean) {
            notify(t('invalid_url', '链接必须以 http:// 或 https:// 开头'));
            return;
        }
        applyLabels(service, labels);
        service.url = clean;
        persist();
    }

    function addService() {
        var name = window.prompt(t('prompt_name', '名称'), '');
        if (!name) return;
        var url = window.prompt(t('prompt_url', '链接地址（搜索链接可用 {query} 占位符）'), 'https://');
        if (!url) return;
        var clean = Navi.sanitizeUrl(url);
        if (!clean) {
            notify(t('invalid_url', '链接必须以 http:// 或 https:// 开头'));
            return;
        }
        config.services.push({
            id: 'custom-' + Date.now().toString(36),
            name: name.trim().slice(0, 60),
            name_en: '',
            url: clean,
            icon: 'globe',
            style: 'black',
            show: true,
            transcode: null
        });
        persist();
    }

    function servicesSection() {
        var $section = $('<section class="navi-services">');
        $section.append($('<h2 class="ui header">').text(t('services', '搜索引擎')));
        $section.append($('<button type="button" class="ui small labeled icon button navi-add-button">')
            .append($('<i class="plus icon">'))
            .append(document.createTextNode(t('add_service', '添加搜索引擎')))
            .on('click', addService));

        var $table = $('<table class="ui celled compact table">');
        var $head = $('<thead>').append($('<tr>')
            .append($('<th>').text(t('col_quick', '快捷')))
            .append($('<th>').text(t('col_name', '名称')))
            .append($('<th>').text(t('col_name_en', '英文名')))
            .append($('<th>').text(t('col_url', '链接')))
            .append($('<th>').text(t('col_actions', '操作'))));
        $table.append($head);

        var $body = $('<tbody>');
        config.services.forEach(function (service, index) {
            var $tr = $('<tr>');
            $tr.append($('<td>').append($('<input type="checkbox">')
                .prop('checked', service.show)
                .on('change', function () {
                    service.show = this.checked;
                    persist();
                })));
            $tr.append($('<td>').text(displayService(service) || '(unnamed)'));
            $tr.append($('<td>').text(service.name_en || ''));
            $tr.append($('<td>').append($('<code>').text(service.url)));
            $tr.append($('<td>').append(actionButtons(index, config.services,
                button('pencil alternate', t('edit', '编辑'), function () { editService(service); })
                    .add(button('trash', t('delete', '删除'), function () {
                        if (!window.confirm(t('delete_confirm', '确定删除？'))) return;
                        config.services.splice(index, 1);
                        persist();
                    })))));
            $body.append($tr);
        });
        $table.append($body);
        $section.append(tableWrapper($table));
        return $section;
    }

    // ----------------------------------------------------------------- links
    function editLink(link) {
        var labels = askLabels(link);
        if (!labels) return;
        var url = window.prompt(t('prompt_url', '链接地址'), link.url);
        if (url === null) return;
        var clean = Navi.sanitizeUrl(url);
        if (!clean) {
            notify(t('invalid_url', '链接必须以 http:// 或 https:// 开头'));
            return;
        }
        applyLabels(link, labels);
        link.url = clean;
        persist();
    }

    function editCategory(category) {
        var labels = askLabels(category);
        if (!labels) return;
        applyLabels(category, labels);
        persist();
    }

    function addLink(category) {
        var name = window.prompt(t('prompt_name', '名称'), '');
        if (!name) return;
        var url = window.prompt(t('prompt_url', '链接地址'), 'https://');
        if (!url) return;
        var clean = Navi.sanitizeUrl(url);
        if (!clean) {
            notify(t('invalid_url', '链接必须以 http:// 或 https:// 开头'));
            return;
        }
        category.links.push({
            name: name.trim().slice(0, 60),
            name_en: '',
            url: clean,
            icon: '',
            style: 'basic',
            show: true
        });
        persist();
    }

    function categoryBlock(section, category, categoryIndex) {
        var $block = $('<div class="navi-category">');

        var $title = $('<h3 class="ui header navi-category-title">');
        var categoryLabel = displayName(category) || t('empty', '暂无内容');
        var categoryEn = (category.names && category.names.en) || category.name_en || '';
        $title.append($('<span>').text(categoryLabel));
        if (LANG !== 'en' && categoryEn && categoryEn !== categoryLabel) {
            $title.append($('<small class="ui grey text">').text(' / ' + categoryEn));
        }
        $block.append($title);

        var $actions = $('<div class="navi-category-actions">');
        $actions.append(actionButtons(categoryIndex, section.categories,
            button('pencil alternate', t('edit', '编辑'), function () { editCategory(category); })
                .add(button('trash', t('delete', '删除'), function () {
                    if (!window.confirm(t('delete_confirm', '确定删除？'))) return;
                    section.categories.splice(categoryIndex, 1);
                    persist();
                }))));
        $actions.append($('<button type="button" class="ui mini button">')
            .text(t('add_link', '添加链接'))
            .on('click', function () { addLink(category); }));
        $block.append($actions);

        var $table = $('<table class="ui celled compact table">');
        $table.append($('<thead>').append($('<tr>')
            .append($('<th>').text(t('col_show', '显示')))
            .append($('<th>').text(t('col_name', '名称')))
            .append($('<th>').text(t('col_url', '链接')))
            .append($('<th>').text(t('col_actions', '操作')))));
        var $body = $('<tbody>');
        category.links.forEach(function (link, linkIndex) {
            var $tr = $('<tr>');
            $tr.append($('<td>').append($('<input type="checkbox">')
                .prop('checked', link.show !== false)
                .on('change', function () {
                    link.show = this.checked;
                    persist();
                })));
            $tr.append($('<td>').text(displayName(link) || '(unnamed)'));
            $tr.append($('<td>').append($('<code>').text(link.url)));
            $tr.append($('<td>').append(actionButtons(linkIndex, category.links,
                button('pencil alternate', t('edit', '编辑'), function () { editLink(link); })
                    .add(button('trash', t('delete', '删除'), function () {
                        if (!window.confirm(t('delete_confirm', '确定删除？'))) return;
                        category.links.splice(linkIndex, 1);
                        persist();
                    })))));
            $body.append($tr);
        });
        $table.append($body);
        $block.append(tableWrapper($table));
        return $block;
    }

    function addCategory(section) {
        var name = window.prompt(t('prompt_category', '分类名称'), '');
        if (!name) return;
        var nameEn = window.prompt(t('prompt_category_en', '分类英文名（可留空）'), '');
        if (nameEn === null) return;
        section.categories.push({
            name: name.trim().slice(0, 60),
            name_en: nameEn.trim().slice(0, 60),
            links: []
        });
        persist();
    }

    function linksSection() {
        var $section = $('<section class="navi-links">');
        $section.append($('<h2 class="ui header">').text(t('links', '导航网站')));
        config.sections.forEach(function (section) {
            var $block = $('<div class="ui segment">');
            $block.append($('<button type="button" class="ui small labeled icon button navi-add-button">')
                .append($('<i class="plus icon">'))
                .append(document.createTextNode(t('add_category', '添加分类')))
                .on('click', function () { addCategory(section); }));
            section.categories.forEach(function (category, index) {
                $block.append(categoryBlock(section, category, index));
            });
            $section.append($block);
        });
        return $section;
    }

    // ------------------------------------------------------------------ render
    function render() {
        $root.empty();
        if (!Navi.storageAvailable()) {
            $root.append($('<div class="ui warning message">').text(t('storage_warning', '当前浏览器禁用了本地存储，自定义内容可能无法保存。')));
        }
        $root.append(toolbar());
        $root.append(servicesSection());
        $root.append(linksSection());
    }

    render();
}());

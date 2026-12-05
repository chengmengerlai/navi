// analytics.js — GA4 dashboard for /analytics/.
//
// All numbers come from /api/analytics, a same-origin Serverless function that
// proxies the GA4 Data API. No credential ever reaches the browser.
//
// Metric mapping (Matomo -> GA4):
//   visitors -> activeUsers, sessions -> sessions, views -> screenPageViews

var API_URL = $('meta[name=analytics_api]').attr('content') || '/api/analytics';
var REFRESH_MS = 60000;

var ANALYTICS_I18N = (window.SITE_I18N && window.SITE_I18N.analytics) || {};
function tr(key, fallback) {
    return ANALYTICS_I18N[key] || fallback;
}
var SERIES = {
    visitors: tr('visitors', '访客数'),
    visits: tr('visits', '访问次数'),
    views: tr('views', '浏览次数')
};
var HOURS = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11',
    '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'];

function unavailable() {
    $('.ui.statistic .value').text('—');
}

// ---------------------------------------------------------------- uptime chip
var establishedAt = new Date($('meta[name=established_at]').attr('content'));
$('#established-at').countdown(establishedAt, {
    elapse: true
}).on('update.countdown', function (event) {
    if (event.elapsed) {
        $(this).html(event.strftime('<div class="ui label"><i class="rocket icon"></i>' + tr('since', '已上线') + '</div><div class="ui label">%D<div class="detail">' + tr('days', '天') + '</div></div><div class="ui label">%-H<div class="detail">' + tr('hours', '小时') + '</div></div><div class="ui label">%-M<div class="detail">' + tr('minutes', '分') + '</div></div><div class="ui label">%-S<div class="detail">' + tr('seconds', '秒') + '</div></div>'));
    };
});

// -------------------------------------------------------------------- numbers
var countUpOptions = {
    useEasing: true,
    useGrouping: true,
    separator: ',',
    decimal: '.',
    prefix: '',
    suffix: ''
};

function counter(id) {
    return new CountUp(id, 0, 0, 0, 2.5, countUpOptions);
}

var counters = {
    online: counter('live-visitors-stat'),
    todayVisitors: counter('today-visitors-stat'),
    todayVisits: counter('today-visits-stat'),
    todayActions: counter('today-actions-stat'),
    yesterdayVisitors: counter('yesterday-visitors-stat'),
    yesterdayVisits: counter('yesterday-visits-stat'),
    yesterdayActions: counter('yesterday-actions-stat'),
    total: counter('total-actions')
};

function loadCounters() {
    $.getJSON(API_URL, { type: 'summary' }).done(function (data) {
        counters.online.update(data.online);
        counters.todayVisitors.update(data.today.visitors);
        counters.todayVisits.update(data.today.sessions);
        counters.todayActions.update(data.today.views);
        counters.yesterdayVisitors.update(data.yesterday.visitors);
        counters.yesterdayVisits.update(data.yesterday.sessions);
        counters.yesterdayActions.update(data.yesterday.views);
    }).fail(unavailable);

    $.getJSON(API_URL, { type: 'total' }).done(function (data) {
        counters.total.update(data.views);
    }).fail(unavailable);
}

// ------------------------------------------------------------ 90-day overview
var summaryChart = echarts.init(document.getElementById('visit-summary'), 'light');
summaryChart.setOption({
    title: {
        text: tr('chart_summary', '访客数据总览（过去 90 天）'),
        left: 'center'
    },
    legend: {
        data: [SERIES.visitors, SERIES.visits, SERIES.views],
        top: 30
    },
    tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
    },
    toolbox: {
        showTitle: false,
        feature: {
            restore: {},
            magicType: { type: ['bar', 'line'] },
            dataView: { readOnly: true },
            saveAsImage: { excludeComponents: ['toolbox', 'dataZoom'] }
        }
    },
    dataZoom: [{
        type: 'slider',
        show: true,
        realtime: true,
        start: 50,
        end: 100
    }],
    grid: { top: 90, left: 55, right: 20, bottom: 60 },
    xAxis: { type: 'category', data: [] },
    yAxis: { type: 'value' },
    series: [
        { name: SERIES.visitors, type: 'bar', data: [] },
        { name: SERIES.visits, type: 'bar', data: [] },
        { name: SERIES.views, type: 'bar', data: [] }
    ]
});
summaryChart.showLoading();

function loadSummaryChart() {
    $.getJSON(API_URL, { type: 'daily', days: 90 }).done(function (data) {
        var days = data.days || [];
        summaryChart.setOption({
            xAxis: { data: days.map(function (day) { return day.date; }) },
            series: [
                { name: SERIES.visitors, data: days.map(function (day) { return day.visitors; }) },
                { name: SERIES.visits, data: days.map(function (day) { return day.sessions; }) },
                { name: SERIES.views, data: days.map(function (day) { return day.views; }) }
            ]
        });
    }).always(function () {
        summaryChart.hideLoading();
    });
}

// --------------------------------------------------------------- 7 x 24 hours
function bubbleSize(value, rows) {
    if (!value) return 0;
    var values = rows.map(function (row) { return row[2]; });
    var max = Math.max.apply(null, values);
    var min = Math.min.apply(null, values);
    if (max === min) return 22;
    return ((value - min) / (max - min)) * 30 + 10;
}

var hourlyChart = echarts.init(document.getElementById('visit-hourly'), 'light');
hourlyChart.setOption({
    title: {
        text: tr('chart_hourly', '访客数据（7×24 小时）'),
        left: 'center'
    },
    legend: {
        data: [SERIES.visitors, SERIES.visits, SERIES.views],
        selectedMode: 'single',
        top: 30
    },
    tooltip: {
        position: 'top',
        formatter: function (params) {
            return params.value[1] + ' ' + params.value[0] + ':00<br>' +
                params.seriesName + ': ' + params.value[2];
        }
    },
    toolbox: {
        showTitle: false,
        feature: {
            restore: {},
            saveAsImage: { excludeComponents: ['toolbox'] }
        }
    },
    grid: { top: 90, left: 115, right: 25, bottom: 40 },
    xAxis: {
        type: 'category',
        data: HOURS,
        boundaryGap: false,
        splitLine: { show: true, lineStyle: { type: 'dashed' } }
    },
    yAxis: {
        type: 'category',
        data: [],
        splitLine: { show: true },
        axisLine: { show: false }
    },
    series: [
        { name: SERIES.visitors, type: 'scatter', data: [] },
        { name: SERIES.visits, type: 'scatter', data: [] },
        { name: SERIES.views, type: 'scatter', data: [] }
    ]
});
hourlyChart.showLoading();

function loadHourlyChart() {
    $.getJSON(API_URL, { type: 'hourly', days: 7 }).done(function (data) {
        var rows = data.hours || [];
        var dates = [];
        rows.forEach(function (row) {
            if (dates.indexOf(row.date) === -1) dates.push(row.date);
        });
        dates.sort();

        var visitors = [];
        var visits = [];
        var actions = [];
        rows.forEach(function (row) {
            visitors.push([row.hour, row.date, row.visitors]);
            visits.push([row.hour, row.date, row.sessions]);
            actions.push([row.hour, row.date, row.views]);
        });

        hourlyChart.setOption({
            yAxis: { data: dates },
            series: [
                {
                    name: SERIES.visitors,
                    data: visitors,
                    symbolSize: function (value) { return bubbleSize(value[2], visitors); }
                },
                {
                    name: SERIES.visits,
                    data: visits,
                    symbolSize: function (value) { return bubbleSize(value[2], visits); }
                },
                {
                    name: SERIES.views,
                    data: actions,
                    symbolSize: function (value) { return bubbleSize(value[2], actions); }
                }
            ]
        });
    }).always(function () {
        hourlyChart.hideLoading();
    });
}

// ------------------------------------------------------------- visitor origin
function worldMapSeries(name) {
    return {
        name: name,
        type: 'map',
        mapType: 'world',
        showLegendSymbol: false,
        itemStyle: {
            emphasis: { label: { show: true } }
        },
        data: []
    };
}

var mapChart = echarts.init(document.getElementById('visit-map'), 'light');
mapChart.setOption({
    title: {
        text: tr('chart_map', '本月访客来源（过去 30 天）'),
        left: 'center'
    },
    legend: {
        data: [SERIES.visitors, SERIES.visits, SERIES.views],
        selectedMode: 'single',
        top: 30
    },
    tooltip: {
        trigger: 'item',
        formatter: function (params) {
            return params.seriesName + ': ' + (params.value || 0);
        }
    },
    toolbox: {
        showTitle: false,
        feature: {
            restore: {},
            saveAsImage: { excludeComponents: ['toolbox'] }
        }
    },
    visualMap: {
        min: 0,
        max: 10,
        text: [tr('high', 'High'), tr('low', 'Low')],
        calculable: true
    },
    series: [worldMapSeries(SERIES.visitors), worldMapSeries(SERIES.visits), worldMapSeries(SERIES.views)]
});
mapChart.showLoading();

function loadMapChart() {
    $.getJSON(API_URL, { type: 'countries', days: 30 }).done(function (data) {
        var countries = data.countries || [];
        var peak = countries.reduce(function (max, item) {
            return Math.max(max, item.visitors);
        }, 0);
        mapChart.setOption({
            visualMap: { max: Math.max(peak, 10) },
            series: [
                {
                    name: SERIES.visitors,
                    data: countries.map(function (item) {
                        return { name: item.country, value: item.visitors };
                    })
                },
                {
                    name: SERIES.visits,
                    data: countries.map(function (item) {
                        return { name: item.country, value: item.sessions };
                    })
                },
                {
                    name: SERIES.views,
                    data: countries.map(function (item) {
                        return { name: item.country, value: item.views };
                    })
                }
            ]
        });
    }).always(function () {
        mapChart.hideLoading();
    });
}

// ------------------------------------------------------- calendar heatmap
// GA4 keeps at most 14 months of data (2 months on the default retention), so
// this chart shows whatever the previous 365 days contain, grouped by year.
var calendarChart = echarts.init(document.getElementById('visit-calendar'), 'light');
calendarChart.showLoading();

function loadCalendarChart() {
    $.getJSON(API_URL, { type: 'calendar', days: 365 }).done(function (data) {
        var rows = data.days || [];
        var years = [];
        rows.forEach(function (row) {
            var year = Number(row.date.slice(0, 4));
            if (years.indexOf(year) === -1) years.push(year);
        });
        years.sort();
        if (!years.length) years = [new Date().getFullYear()];

        var container = document.getElementById('visit-calendar');
        container.style.height = (years.length * 200 + 80) + 'px';

        var peak = rows.reduce(function (max, row) {
            return Math.max(max, row.views);
        }, 0);

        var option = {
            title: {
                text: tr('chart_calendar', '历年浏览数据（近 365 天）'),
                left: 'center'
            },
            tooltip: {
                position: 'top',
                formatter: function (params) {
                    return params.data[0] + ' ' + SERIES.views + ': ' + params.data[1];
                }
            },
            toolbox: {
                showTitle: false,
                feature: {
                    restore: {},
                    saveAsImage: { excludeComponents: ['toolbox'] }
                }
            },
            visualMap: {
                min: 0,
                max: Math.max(peak, 10),
                calculable: true,
                orient: 'horizontal',
                top: 'top',
                left: 0
            },
            calendar: years.map(function (year, index) {
                return { range: String(year), right: 5, top: 70 + index * 200 };
            }),
            series: years.map(function (year, index) {
                return {
                    type: 'heatmap',
                    coordinateSystem: 'calendar',
                    calendarIndex: index,
                    data: []
                };
            })
        };

        rows.forEach(function (row) {
            var index = years.indexOf(Number(row.date.slice(0, 4)));
            if (index >= 0) option.series[index].data.push([row.date, row.views]);
        });

        calendarChart.setOption(option, true);
        calendarChart.resize();
    }).always(function () {
        calendarChart.hideLoading();
    });
}

// ---------------------------------------------------------------- refresh loop
function refreshAll() {
    loadCounters();
    loadSummaryChart();
    loadHourlyChart();
    loadMapChart();
    loadCalendarChart();
}

refreshAll();
setInterval(function () {
    if (!document.hidden) {
        refreshAll();
    };
}, REFRESH_MS);

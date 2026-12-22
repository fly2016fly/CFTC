/* CFTC 手机版看板 —— 只读静态站点 */
(function () {
  'use strict';

  var S = { meta: null, data: null, key: '', tab: 'overview', weeks: 156, ex: false, open: {} };
  var WEEKS = [26, 52, 78, 104, 156, 260];   // 半年 / 1年 / 1.5年 / 2年 / 3年 / 5年
  var CHARTS = [];
  var SPOT_SCALE = { CAD: 100 / 2204.62262 };
  var PLABEL = {
    GC: 'CMX金', SI: 'CMX银', HG: 'CMX铜', ALI: 'CMX铝', PL: 'CMX铂', PA: 'CMX钯',
    CL: 'WTI原油', S: 'CBOT大豆', C: 'CBOT玉米', W: 'CBOT小麦', ZM: 'CBOT豆粕', ZL: 'CBOT豆油',
    RS: 'ICE菜油', CT: 'ICE棉花', SB: 'ICE白糖', CC: 'ICE可可', KC: 'ICE咖啡',
    XAU: '伦敦金', XAG: '伦敦银', CAD: '伦铜折算', OIL: '布伦特原油',
    AHD: 'LME铝', ZSD: 'LME锌', NID: 'LME镍', SND: 'LME锡', PBD: 'LME铅'
  };

  // 对照线特殊样式：布伦特原油与 WTI 同单位同量级，画实线 + 独立色 + 标末值
  var SPOT_STYLE = {
    OIL: { name: '布伦特原油', color: '#dd9134', dash: false, w: 1.5, end: true }
  };
  var LMEP = { CAD: 'LME铜', AHD: 'LME铝', ZSD: 'LME锌', NID: 'LME镍', SND: 'LME锡', PBD: 'LME铅' };
  var GROUPS = [
    { id: 'mm', name: '基金', color: '#7d5ba6' },
    { id: 'prod', name: '产业', color: '#d6453f' },
    { id: 'swap', name: '银行（swap）', color: '#2f9e63' },
    { id: 'other', name: '其它可报告', color: '#dd9134' }
  ];
  var LCATS = [
    { id: 'investment_funds', name: '投资基金', color: '#7d5ba6' },
    { id: 'investment_firms', name: '投资公司/信贷', color: '#2f6fd0' },
    { id: 'other_financial', name: '其他金融机构', color: '#dd9134' },
    { id: 'commercial', name: '商业机构', color: '#d6453f' }
  ];

  var $ = function (s) { return document.querySelector(s); };
  var isDark = function () { return window.matchMedia('(prefers-color-scheme: dark)').matches; };
  function TH() {
    return isDark()
      ? { axis: '#7c838f', split: '#262b33', text: '#e6e8ec', tipBg: '#1e2126', tipBd: '#2a2f37', grid: '#3a4049', card: '#1e2126' }
      : { axis: '#8b929d', split: '#eef0f4', text: '#1f2329', tipBg: '#ffffff', tipBd: '#e3e5e9', grid: '#cfd3da', card: '#ffffff' };
  }

  function num(v) {
    if (v == null || isNaN(v)) return '-';
    return Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
  }
  function short(v) {
    if (v == null || isNaN(v)) return '';
    var a = Math.abs(v);
    if (a >= 100000) return (v / 10000).toFixed(1) + '万';
    if (a >= 10000) return (v / 10000).toFixed(2) + '万';
    if (a >= 100) return String(Math.round(v));
    if (a >= 1) return v.toFixed(2);
    return v.toFixed(3);
  }
  function axFmt(v) {
    return Math.abs(v) >= 10000 ? (v / 10000).toFixed(Math.abs(v) % 10000 ? 1 : 0) + '万' : v;
  }
  function ls(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- 数据窗口 ---------- */
  var MAXD = null;
  function maxOf(a) { return a && a.length ? a[a.length - 1] : null; }
  function calcMax(d) {
    var c = [maxOf(d.cot && d.cot.d), maxOf(d.bank && d.bank.d)];
    if (d.lme) ['TOTAL', 'OTHER'].forEach(function (k) { if (d.lme[k]) c.push(maxOf(d.lme[k].d)); });
    if (d.px) Object.keys(d.px).forEach(function (k) { c.push(maxOf(d.px[k].d)); });
    return c.filter(Boolean).sort().pop() || null;
  }
  function minDate() {
    if (!S.weeks || !MAXD) return null;
    var t = new Date(MAXD + 'T00:00:00Z').getTime() - S.weeks * 7 * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }
  function pts(dates, vals, k) {
    var lo = minDate(), out = [];
    if (!dates) return out;
    for (var i = 0; i < dates.length; i++) {
      if (vals[i] == null) continue;
      if (lo && dates[i] < lo) continue;
      out.push([dates[i], k ? vals[i] * k : vals[i]]);
    }
    return out;
  }
  function diffArr(a, b) {
    return (a || []).map(function (v, i) { return (v == null || b[i] == null) ? null : v - b[i]; });
  }

  /* ---------- 图表公共 ---------- */
  function grid() { return { left: 46, right: 46, top: 34, bottom: 24 }; }
  function baseOpt() {
    var T = TH();
    return {
      animation: false,
      grid: grid(),
      textStyle: { fontFamily: '-apple-system,"PingFang SC",sans-serif' },
      xAxis: {
        type: 'time', splitNumber: 4,
        min: minDate() || undefined, max: MAXD || undefined,
        axisLine: { lineStyle: { color: T.grid } },
        axisTick: { show: false },
        axisLabel: { color: T.axis, fontSize: 10, hideOverlap: true },
        splitLine: { show: false }
      },
      yAxis: {
        type: 'value', scale: true, splitNumber: 4,
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: T.axis, fontSize: 10, formatter: axFmt },
        splitLine: { lineStyle: { color: T.split } }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: T.grid } },
        backgroundColor: T.tipBg, borderColor: T.tipBd,
        textStyle: { color: T.text, fontSize: 11 },
        confine: true,
        formatter: function (arr) {
          if (!arr || !arr.length) return '';
          var s = '<div style="margin-bottom:3px;opacity:.7">' + arr[0].axisValueLabel + '</div>';
          arr.forEach(function (t) {
            s += '<div style="display:flex;gap:10px;justify-content:space-between">' +
              '<span>' + t.marker + t.seriesName + '</span><b>' + num(t.value && t.value[1]) + '</b></div>';
          });
          return s;
        }
      }
    };
  }
  function line(name, data, color, o) {
    o = o || {};
    var T = TH();
    var s = {
      name: name, type: 'line', showSymbol: false, symbol: 'none',
      lineStyle: { width: o.w || 1.6, color: color, type: o.dash ? 'dashed' : 'solid' },
      itemStyle: { color: color }, data: data, connectNulls: false,
      endLabel: o.noEnd ? undefined : {
        show: true, formatter: function (p) { return short(p.value[1]); },
        color: color, fontSize: 10, offset: [2, o.dy || 0],
        backgroundColor: T.card, padding: [1, 2], borderRadius: 3
      },
      z: o.z || 3
    };
    if (o.zero) {
      s.markLine = {
        silent: true, symbol: 'none', label: { show: false },
        lineStyle: { color: T.grid, type: 'dashed', width: 1 }, data: [{ yAxis: 0 }]
      };
    }
    return s;
  }
  function legendOpt() {
    var T = TH();
    return { top: 2, right: 4, left: 'auto', itemWidth: 12, itemHeight: 2, itemGap: 8,
      textStyle: { color: T.axis, fontSize: 10 } };
  }
  function spread(series) {
    var items = series.map(function (s, i) {
      var d = s.data;
      return { i: i, v: d && d.length ? d[d.length - 1][1] : null, on: !!s.endLabel };
    }).filter(function (x) { return x.v != null && x.on; }).sort(function (a, b) { return b.v - a.v; });
    var n = items.length;
    items.forEach(function (it, rank) {
      var lb = series[it.i].endLabel;
      var xo = (lb.offset && lb.offset[0] != null) ? lb.offset[0] : 2;
      lb.offset = [xo, Math.round((rank - (n - 1) / 2) * 12)];
    });
  }
  function emptyOpt(text) {
    var T = TH();
    var o = baseOpt();
    o.title = { text: text, left: 'center', top: 'middle',
      textStyle: { color: T.axis, fontSize: 11, fontWeight: 400 } };
    o.series = [];
    return o;
  }

  /* ---------- 各面板 option ---------- */
  function optPrice(oi) {
    var d = S.data, m = d.m, T = TH();
    var isLME = S.tab === 'lme';
    var futKey = isLME ? m.lmePx : m.fut;
    var spotKey = isLME ? null : m.spot;
    var f = d.px && d.px[futKey];
    if (!f || !f.d.length) return emptyOpt('暂无价格数据');

    var o = baseOpt();
    var series = [line(isLME ? (LMEP[futKey] || futKey) : ('期货 ' + (PLABEL[futKey] || futKey)),
      pts(f.d, f.c), '#2f6fd0', { w: 1.8 })];
    var axes = [o.yAxis];

    var sp = spotKey && d.px ? d.px[spotKey] : null;
    if (sp && sp.d.length) {
      var k = SPOT_SCALE[spotKey] || 1;
      var st = SPOT_STYLE[spotKey] || {};
      series.push(line(st.name || ('现货 ' + (PLABEL[spotKey] || spotKey)), pts(sp.d, sp.c, k),
        st.color || T.axis,
        { dash: st.dash === undefined ? true : st.dash, w: st.w || 1.3, noEnd: !st.end }));
    }

    var oiSrc = isLME ? (d.lme && d.lme[S.ex ? 'OTHER' : 'TOTAL']) : d.cot;
    if (oi && oiSrc && oiSrc.d && oiSrc.d.length) {
      var idx = axes.length;
      axes.push({ type: 'value', scale: true, position: 'right', splitNumber: 3, splitLine: { show: false },
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: T.axis, fontSize: 10, formatter: axFmt, margin: 6 } });
      var ois = line('总持仓', pts(oiSrc.d, oiSrc.oi), T.axis, { w: 1.3, noEnd: true });
      ois.yAxisIndex = idx;
      ois.areaStyle = { color: isDark() ? 'rgba(140,150,165,0.10)' : 'rgba(111,119,135,0.08)' };
      series.push(ois);
    }
    o.yAxis = axes.length > 1 ? axes : o.yAxis;
    o.series = series;
    var lg = legendOpt();
    if (axes.length > 1) {
      var priceNames = series.filter(function (x) { return x.name !== '总持仓'; })
        .map(function (x) { return x.name; });
      o.legend = [
        Object.assign({}, lg, { left: 0, data: priceNames }),
        Object.assign({}, lg, { left: 'auto', right: o.grid.right, data: ['总持仓'] })
      ];
    } else {
      o.legend = lg;
    }
    spread(series);
    return o;
  }

  function optNet4() {
    var d = S.data;
    if (!d.cot) return emptyOpt('无持仓数据');
    var o = baseOpt(), c = d.cot, series = [];
    GROUPS.forEach(function (g, i) {
      series.push(line(g.name, pts(c.d, diffArr(c[g.id].map(function (x) { return x[0]; }),
        c[g.id].map(function (x) { return x[1]; }))), g.color, { w: 1.6, zero: i === 0 }));
    });
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  function optGroup(gid) {
    var d = S.data;
    if (!d.cot) return emptyOpt('无持仓数据');
    var g = GROUPS.filter(function (x) { return x.id === gid; })[0];
    var c = d.cot;
    var L = c[gid].map(function (x) { return x[0]; });
    var Sh = c[gid].map(function (x) { return x[1]; });
    var o = baseOpt();
    var series = [
      line('多头', pts(c.d, L), '#2f6fd0', { dy: -7 }),
      line('空头', pts(c.d, Sh), '#dd9134', { dy: 0 }),
      line('净持仓', pts(c.d, diffArr(L, Sh)), TH().text, { w: 2.1, dy: 7, zero: true })
    ];
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  function optBankNet() {
    var b = S.data.bank;
    if (!b) return emptyOpt('该品种无银行持仓数据');
    var o = baseOpt(), series = [];
    [['US', '美国银行', '#d99a2b'], ['NON_US', '非美国银行', '#2f6fd0'], ['TOTAL', '全部银行', '#8b929d']]
      .forEach(function (x, i) {
        var k = b[x[0]];
        series.push(line(x[1], pts(b.d, diffArr(k.l, k.s)), x[2],
          { w: x[0] === 'TOTAL' ? 1.3 : 1.8, dash: x[0] === 'TOTAL', zero: i === 0 }));
      });
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  function optBankGroup(bucket) {
    var b = S.data.bank;
    if (!b) return emptyOpt('该品种无银行持仓数据');
    var k = b[bucket];
    var o = baseOpt();
    var series = [
      line('多头', pts(b.d, k.l), '#2f6fd0', { dy: -7 }),
      line('空头', pts(b.d, k.s), '#dd9134', { dy: 0 }),
      line('净持仓', pts(b.d, diffArr(k.l, k.s)), TH().text, { w: 2.1, dy: 7, zero: true })
    ];
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  function lmeBlk() {
    var d = S.data;
    if (!d.lme) return null;
    return d.lme[S.ex ? 'OTHER' : 'TOTAL'] || d.lme.TOTAL;
  }

  function optLmeNet() {
    var blk = lmeBlk();
    if (!blk) return emptyOpt('该品种暂无 COTR 数据');
    var o = baseOpt(), series = [], has = false;
    LCATS.forEach(function (g, i) {
      var c = blk.cats[g.id];
      var dd = pts(blk.d, diffArr(c.l, c.s));
      if (dd.length) has = true;
      series.push(line(g.name, dd, g.color, { w: 1.6, zero: i === 0 }));
    });
    if (!has) return emptyOpt('当前窗口内无 COTR 数据，可点「全部」查看');
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  function optLmeCat(cid) {
    var blk = lmeBlk();
    if (!blk) return emptyOpt('该品种暂无 COTR 数据');
    var c = blk.cats[cid];
    var dd = pts(blk.d, diffArr(c.l, c.s));
    if (!dd.length) return emptyOpt('当前窗口内无 COTR 数据，可点「全部」查看');
    var o = baseOpt();
    var series = [
      line('多头', pts(blk.d, c.l), '#2f6fd0', { dy: -7 }),
      line('空头', pts(blk.d, c.s), '#dd9134', { dy: 0 }),
      line('净持仓', dd, TH().text, { w: 2.1, dy: 7, zero: true })
    ];
    o.series = series; o.legend = legendOpt(); spread(series);
    return o;
  }

  /* ---------- 渲染 ---------- */
  function mkt() {
    return S.meta.markets.filter(function (x) { return x.key === S.key; })[0];
  }
  function tabsOf(m) {
    var out = [];
    if (m.flags.indexOf('cftc') >= 0) out = ['overview', 'detail', 'bank'];
    if (m.flags.indexOf('lme') >= 0) out.push('lme');
    return out;
  }

  function renderTabs() {
    var m = mkt(), ok = tabsOf(m);
    Array.prototype.forEach.call($('#tabs').children, function (b) {
      var t = b.dataset.tab, on = ok.indexOf(t) >= 0;
      b.classList.toggle('on', t === S.tab);
      b.classList.toggle('dis', !on);
      b.disabled = !on;
    });
    var ex = $('#btnEx');
    var canEx = S.tab === 'lme' && m.hasCotr;
    ex.disabled = !canEx;
    ex.classList.toggle('on', canEx && S.ex);
  }

  function panelEl(title, sub, cls) {
    var p = document.createElement('div');
    p.className = 'panel';
    var h = document.createElement('div');
    h.className = 'ph';
    h.innerHTML = title + (sub ? '<span class="sub">' + sub + '</span>' : '');
    p.appendChild(h);
    var c = document.createElement('div');
    c.className = cls;
    p.appendChild(c);
    return { panel: p, box: c, head: h };
  }

  function cardEl(title, vals, id, cls) {
    var p = document.createElement('div');
    p.className = 'panel';
    var t = document.createElement('div');
    t.className = 'card-toggle';
    var open = S.open[S.tab] === id;
    t.innerHTML = '<span class="arrow">' + (open ? '▾' : '▸') + '</span>' +
      '<span class="nm">' + title + '</span>' +
      (open ? '' : '<span class="vals">' + (vals || '') + '</span>');
    t.onclick = function () {
      S.open[S.tab] = (S.open[S.tab] === id) ? null : id;
      lsSet('cftc.m.open', S.open);
      render();
    };
    p.appendChild(t);
    if (!open) return { panel: p, box: null };
    var c = document.createElement('div');
    c.className = cls;
    p.appendChild(c);
    return { panel: p, box: c };
  }

  function mkChart(box, opt) {
    if (!box) return;
    var ch = echarts.init(box, null, { renderer: 'canvas' });
    ch.setOption(opt);
    CHARTS.push(ch);
  }

  function latestVals(pairs) {
    var out = [];
    pairs.forEach(function (p) {
      var d = p[0], v = p[1];
      if (d && d.length && v && v.length) {
        var last = v[v.length - 1];
        out.push(p[2] + ' ' + short(last));
      }
    });
    return out.join(' / ');
  }

  function render() {
    CHARTS.forEach(function (c) { try { c.dispose(); } catch (e) {} });
    CHARTS = [];
    var main = $('#panels');
    main.innerHTML = '';
    var d = S.data, m = d.m;
    renderTabs();

    if (S.tab === 'overview') {
      var p1 = panelEl('价格', '右轴：总持仓', 'chart-price');
      main.appendChild(p1.panel); mkChart(p1.box, optPrice(true));
      var p2 = panelEl('净持仓', '', 'chart-net');
      main.appendChild(p2.panel); mkChart(p2.box, optNet4());

    } else if (S.tab === 'detail') {
      var dp = panelEl('价格', '右轴：总持仓', 'chart-price');
      main.appendChild(dp.panel); mkChart(dp.box, optPrice(true));
      GROUPS.forEach(function (g) {
        var p = panelEl(g.name, '', 'chart-card');
        main.appendChild(p.panel);
        mkChart(p.box, optGroup(g.id));
      });

    } else if (S.tab === 'bank') {
      var bp = panelEl('价格', '右轴：总持仓', 'chart-price');
      main.appendChild(bp.panel); mkChart(bp.box, optPrice(true));
      var bn = panelEl('净持仓对比', '美银 / 非美银 / 合计', 'chart-net');
      main.appendChild(bn.panel); mkChart(bn.box, optBankNet());
      [['US', '美国银行'], ['NON_US', '非美国银行']].forEach(function (x) {
        var p = panelEl(x[1], '', 'chart-card');
        main.appendChild(p.panel);
        mkChart(p.box, optBankGroup(x[0]));
      });

    } else if (S.tab === 'lme') {
      var lp = panelEl('价格', 'LME 3 个月 · 右轴：总持仓（吨）', 'chart-price');
      main.appendChild(lp.panel); mkChart(lp.box, optPrice(true));
      var ln = panelEl(S.ex ? '净持仓（已去对冲）' : '净持仓', '', 'chart-net');
      main.appendChild(ln.panel); mkChart(ln.box, optLmeNet());
      LCATS.forEach(function (g) {
        var p = panelEl(g.name, '', 'chart-card');
        main.appendChild(p.panel);
        mkChart(p.box, optLmeCat(g.id));
      });
    }
  }

  /* ---------- 数据加载 ---------- */
  function loadMarket(key) {
    $('#panels').innerHTML = '<div class="loading">加载中…</div>';
    return fetch('data/' + key + '.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      S.data = d;
      S.key = key;
      MAXD = calcMax(d);
      syncPills();
      lsSet('cftc.m.state', { key: key, tab: S.tab, weeks: S.weeks, ex: S.ex });
      render();
      window.scrollTo(0, 0);
    });
  }

  function switchMarket(key) {
    var m = S.meta.markets.filter(function (x) { return x.key === key; })[0];
    if (!m) return;
    var ok = tabsOf(m);
    if (ok.indexOf(S.tab) < 0) S.tab = ok[0];
    loadMarket(key);
  }

  function fillPills() {
    var bar = $('#pillsBar');
    bar.innerHTML = '';
    S.meta.markets.forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'pill' + (m.key === S.key ? ' on' : '') +
        (m.flags.length > 1 ? ' dual' : '');
      b.textContent = m.cn;
      b.dataset.key = m.key;
      b.onclick = function () { switchMarket(m.key); };
      bar.appendChild(b);
    });
  }

  function syncPills() {
    var bar = $('#pillsBar');
    if (!bar) return;
    Array.prototype.forEach.call(bar.children, function (b) {
      var on = b.dataset.key === S.key;
      b.classList.toggle('on', on);
      if (on) {
        var target = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
        bar.scrollLeft = Math.max(0, target);
      }
    });
  }

  function bind() {
    $('#tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      S.tab = b.dataset.tab;
      lsSet('cftc.m.state', { key: S.key, tab: S.tab, weeks: S.weeks, ex: S.ex });
      render();
      window.scrollTo(0, 0);
    });
    Array.prototype.forEach.call(document.querySelectorAll('footer .qbtn'), function (b) {
      b.onclick = function () {
        S.weeks = +b.dataset.w;
        Array.prototype.forEach.call(document.querySelectorAll('footer .qbtn'), function (x) {
          x.classList.toggle('on', x === b);
        });
        lsSet('cftc.m.state', { key: S.key, tab: S.tab, weeks: S.weeks, ex: S.ex });
        render();
      };
    });
    $('#btnEx').onclick = function () {
      S.ex = !S.ex;
      lsSet('cftc.m.state', { key: S.key, tab: S.tab, weeks: S.weeks, ex: S.ex });
      render();
    };
    var onResize = function () { CHARTS.forEach(function (c) { try { c.resize(); } catch (e) {} }); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', function () { setTimeout(onResize, 300); });
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', function () { render(); });
  }

  function boot() {
    fetch('data/markets.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (meta) {
      S.meta = meta;
      var st = ls('cftc.m.state', {});
      S.weeks = WEEKS.indexOf(st.weeks) >= 0 ? st.weeks : 156;
      S.ex = !!st.ex;
      S.open = {};
      S.key = st.key && meta.markets.some(function (x) { return x.key === st.key; })
        ? st.key : meta.markets[0].key;
      var m0 = meta.markets.filter(function (x) { return x.key === S.key; })[0];
      S.tab = st.tab && tabsOf(m0).indexOf(st.tab) >= 0 ? st.tab : tabsOf(m0)[0];
      $('#asof').textContent = '数据至 ' + (meta.dataThrough || '-');
      Array.prototype.forEach.call(document.querySelectorAll('footer .qbtn'), function (b) {
        b.classList.toggle('on', +b.dataset.w === S.weeks);
      });
      fillPills();
      bind();
      loadMarket(S.key);
    });
  }

  boot();
})();

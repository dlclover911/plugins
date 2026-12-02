/* QX/Loon/Egern 三平台兼容版，基于原脚本 + 兼容垫片，参数默认值在下一行改。 */
var __QX_ARGS__ = { usePassword: true, useGithub: false, useLinuxdo: false, enabled: true, account: '', sitePassword: '[待填] 在这里填 AgentRouter 密码' };
/* ============================================================
 * 三平台兼容垫片（2026-11-30 为 QX 迁移添加）
 * - Loon / Egern(兼容模式): 本身就有 $httpClient / $persistentStore /
 *   $notification，本垫片直接跳过，原逻辑不变。
 * - Quantumult X: 没有上面三件套，本垫片用 $task.fetch / $prefs /
 *   $notify 把它们补出来；$argument 在 QX 没有参数注入，改用脚本
 *   顶部 __QX_ARGS__ 里写死的默认值（要改参数就改那一行）。
 * 注意: QX 的 $prefs 与 Loon/Egern 的 $persistentStore 不互通，
 * 迁移后需要抓包的脚本要在 QX 里重新抓一次。
 * ============================================================ */
var __QX_ENV__ = (typeof $httpClient === 'undefined' && typeof $task !== 'undefined');
if (__QX_ENV__) {
  var $argument = (typeof __QX_ARGS__ !== 'undefined' && __QX_ARGS__) ? __QX_ARGS__ : {};
  try {
    var __sp = (typeof $environment !== 'undefined' && $environment && $environment.sourcePath) || '';
    var __hi = __sp.indexOf('#');
    if (__hi >= 0) {
      __sp.substring(__hi + 1).split('&').forEach(function (kv) {
        var __i = kv.indexOf('=');
        if (__i > 0) {
          var __k = decodeURIComponent(kv.substring(0, __i));
          var __v = decodeURIComponent(kv.substring(__i + 1));
          if (__v) $argument[__k] = __v;
        }
      });
    }
  } catch (_) {}
  try {
    if (!$argument.account) {
      var __pa = $prefs.valueForKey('agentrouter_account');
      if (__pa) $argument.account = __pa;
    }
    if (!$argument.sitePassword || String($argument.sitePassword).indexOf('[待填]') === 0) {
      var __pp = $prefs.valueForKey('agentrouter_sitePassword');
      if (__pp) $argument.sitePassword = __pp;
    }
  } catch (_) {}
  var $persistentStore = {
    read: function (k) { var v = $prefs.valueForKey(k); return v == null ? null : v; },
    write: function (v, k) { return $prefs.setValueForKey(String(v), k); }
  };
  var $notification = {
    post: function (t, s, b, u) {
      var opt = {};
      if (typeof u === 'string' && u) opt['open-url'] = u;
      else if (u && typeof u === 'object') opt = u;
      $notify(t, s || '', b || '', opt);
    }
  };
  var __mkFetch = function (method) {
    return function (opts, cb) {
      if (typeof opts === 'string') opts = { url: opts };
      var o = { url: opts.url, method: method, headers: opts.headers || {} };
      if (opts.body != null) o.body = opts.body;
      if (opts.node) o.policy = String(opts.node);
      if (opts['auto-redirect'] === false) o.redirection = false;
      $task.fetch(o).then(function (r) {
        cb(null, { status: r.statusCode, headers: r.headers || {} }, r.body == null ? '' : r.body);
      }, function (e) {
        cb((e && e.error) ? e.error : String(e), null, '');
      });
    };
  };
  var $httpClient = { get: __mkFetch('GET'), post: __mkFetch('POST') };
}
/* ==================== 垫片结束，以下是原脚本 ==================== */

(function () {
  'use strict';
  var origin = 'https://agentrouter.org';
  var consoleURL = origin + '/console';
  var args = typeof $argument !== 'undefined' ? $argument : {};
  if (typeof args === 'string') {
    try { args = JSON.parse(args); } catch (_) { args = {}; }
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) args = {};
  function enabled(value, fallback) {
    if (value === undefined || value === null) return fallback;
    return value === true || value === 'true' || value === 1 || value === '1';
  }
  var choices = [enabled(args.usePassword, true), enabled(args.useGithub, false), enabled(args.useLinuxdo, false)];
  var selectedCount = choices.filter(function (value) { return value; }).length;
  var mode = choices[0] ? 'password' : choices[1] ? 'github' : 'linuxdo';
  function finish(title, detail) {
    console.log('[AgentRouter] ' + title);
    try { $notification.post('AgentRouter 签到', title, detail, consoleURL); } catch (_) {}
    $done();
  }
  function decode(body) {
    if (body && typeof body === 'object') return body;
    try { return JSON.parse(body); } catch (_) { return null; }
  }
  function httpCode(response) {
    if (!response) return 0;
    return Number(response.status || response.statusCode || 0) || 0;
  }
  function headers(json) {
    var h = { Accept: 'application/json' };
    if (json) {
      h['Content-Type'] = 'application/json';
      h.Origin = origin;
      h.Referer = origin + '/login';
    }
    return h;
  }
  function options(path, json) {
    return { url: origin + path, timeout: 10000, headers: headers(json),
      insecure: false, 'auto-redirect': false, 'auto-cookie': false };
  }
  if (selectedCount !== 1) return finish('请只开启一种登录方式', '在插件设置中，邮箱或用户名、GitHub、Linux DO 三项只保留一项开启。未发送登录请求。');
  if (mode === 'github' || mode === 'linuxdo') {
    var provider = mode === 'github' ? 'GitHub' : 'Linux DO';
    return finish(provider + ' · 请完成官网授权', '点通知打开控制台；如已登录，先点「注销」，再选「使用 ' + provider + ' 登录」。');
  }
  var account = typeof args.account === 'string' ? args.account.trim() : '';
  var password = typeof args.sitePassword === 'string' ? args.sitePassword : '';
  if (!account || !password) return finish('尚未填写站内账号或密码', '仅在 Loon 本机设置填写。请勿填写 Google 邮箱的密码。');
  var UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  var BACKUP = 'https://ps.air-outer.com';
  function mkOpts(base, path, json, style) {
    if (style === 'string') return base + path;
    if (style === 'minimal') {
      var h = { Accept: 'application/json', 'User-Agent': UA };
      if (json) { h['Content-Type'] = 'application/json'; h.Origin = base; h.Referer = base + '/login'; }
      return { url: base + path, headers: h };
    }
    var o = options(path, json);
    o.url = base + path;
    if (json) { o.headers.Origin = base; o.headers.Referer = base + '/login'; }
    return o;
  }
  var attempts = [
    { label: '备用站极简参数', base: BACKUP, style: 'minimal' },
    { label: '主站极简参数', base: origin, style: 'minimal' },
    { label: '主站纯URL', base: origin, style: 'string' },
    { label: '主站完整参数', base: origin, style: 'full' }
  ];
  var round = 0;
  var fails = [];
  function money(q) { return '$' + (Number(q) / 500000).toFixed(2); }
  function deltaMoney(d) { return (d >= 0 ? '+$' : '-$') + (Math.abs(Number(d)) / 500000).toFixed(2); }
  function dumpNums(obj) {
    var out = [];
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) { var v = obj[k]; if (typeof v === 'number' || typeof v === 'boolean') out.push(k + '=' + v); }
    return out;
  }
  function cookieFrom(headers) {
    if (!headers) return '';
    var raw = null;
    for (var k in headers) { if (String(k).toLowerCase() === 'set-cookie') { raw = headers[k]; break; } }
    if (!raw) return '';
    var arr = Array.isArray(raw) ? raw : [raw];
    var parts = [];
    arr.forEach(function (c) { var seg = String(c).split(';')[0].trim(); if (seg) parts.push(seg); });
    return parts.join('; ');
  }
  function awardFrom(data) {
    if (!data || typeof data !== 'object') return null;
    for (var k in data) {
      if (k === 'quota' || k === 'used_quota' || k === 'checked_in') continue;
      if (/check_?in|award|reward|bonus|grant/i.test(k) && typeof data[k] === 'number' && data[k] > 0) return { key: k, value: data[k] };
    }
    return null;
  }
  function doLogin(at) {
    var style = at.style === 'string' ? 'minimal' : at.style;
    var request = mkOpts(at.base, '/api/user/login?turnstile=', true, style);
    request.body = JSON.stringify({ username: account, password: password });
    $httpClient.post(request, function (error, response, body) {
      if (error || !response) return finish('未确认签到结果', '连接失败，未自动重试。请先检查官网额度。通道: ' + at.label);
      if (httpCode(response) === 429) return finish('触发站点限流', '未自动重试，请稍后在官网检查。');
      if (httpCode(response) !== 200) return finish('站点未受理登录', 'HTTP ' + httpCode(response) + '，请在官网检查。通道: ' + at.label);
      var result = decode(body);
      if (!result || typeof result.success !== 'boolean') return finish('未确认签到结果', '响应不是预期格式，请在官网检查。通道: ' + at.label);
      if (!result.success) return finish('登录未成功', '请在官网确认账号、密码或是否需要验证。通道: ' + at.label);
      console.log('[AgentRouter] login data numeric: ' + (dumpNums(result.data).join(', ') || 'none'));
      var checkedIn = !!(result.data && result.data.checked_in === true);
      var ck = cookieFrom(response.headers);
      var uid = result.data && result.data.id ? String(result.data.id) : '';
      if (ck && uid) { try { $persistentStore.write(ck, 'agentrouter_cookie'); $persistentStore.write(uid, 'agentrouter_uid'); $persistentStore.write(at.base, 'agentrouter_base'); } catch (_) {} }
      var selfTries = [
        { label: 'cookie+uid', headers: { Accept: 'application/json', 'User-Agent': UA, Cookie: ck, 'New-Api-User': uid } },
        { label: 'cookie', headers: { Accept: 'application/json', 'User-Agent': UA, Cookie: ck } }
      ];
      function fetchSelf(i, done) {
        if (i >= selfTries.length) return done(null);
        var t = selfTries[i];
        $httpClient.get({ url: at.base + '/api/user/self', headers: t.headers }, function (e2, r2, b2) {
          var self = !e2 && httpCode(r2) === 200 ? decode(b2) : null;
          console.log('[AgentRouter] self try ' + t.label + ': ' + (self && self.data ? 'ok' : ('fail ' + (e2 ? String(e2).slice(0, 60) : httpCode(r2)))));
          if (self && self.data) return done(self);
          fetchSelf(i + 1, done);
        });
      }
      fetchSelf(0, function (self) {
        var nowQ = self && typeof self.data.quota === 'number' ? self.data.quota : null;
        console.log('[AgentRouter] self numeric: ' + (self ? (dumpNums(self.data).join(', ') || 'none') : 'all tries failed'));
        var lastQ = null;
        try { var lv = $persistentStore.read('agentrouter_last_quota'); if (lv != null && lv !== '') lastQ = Number(lv); } catch (_) {}
        if (nowQ != null) { try { $persistentStore.write(String(nowQ), 'agentrouter_last_quota'); } catch (_) {} }
        var award = awardFrom(result.data);
        var bal = '';
        if (nowQ != null) {
          if (preQ != null) bal = '余额 ' + money(preQ) + ' → ' + money(nowQ) + '（本次 ' + deltaMoney(nowQ - preQ) + '）';
          else if (award) bal = '签到 ' + deltaMoney(award.value) + '｜余额 ' + money(nowQ - award.value) + ' → ' + money(nowQ);
          else if (lastQ != null && lastQ !== nowQ) bal = '余额 ' + money(lastQ) + ' → ' + money(nowQ) + '（较上次记录 ' + deltaMoney(nowQ - lastQ) + '，含期间消费）';
          else bal = '当前余额 ' + money(nowQ);
        }
        if (checkedIn) return finish('签到成功', (bal ? bal + '。' : 'AgentRouter 确认新增额度已到账。') + '通道: ' + at.label);
        return finish('登录成功，未确认新增额度', '可能今天已领取。' + (bal ? bal + '。' : '请在官网看余额。') + '通道: ' + at.label);
      });
    });
  }
  function tryStatus(i) {
    if (i >= attempts.length) {
      console.log('[AgentRouter] round ' + (round + 1) + ' all failed: ' + fails.join(' | '));
      if (round < 2 && typeof setTimeout === 'function') {
        round++;
        fails = [];
        console.log('[AgentRouter] retry round ' + (round + 1) + ' in 20s');
        return setTimeout(function () { tryStatus(0); }, 20000);
      }
      return finish('无法确认站点登录状态', '未发送密码。三轮重试均失败: ' + fails.join(' | '));
    }
    var at = attempts[i];
    var called = false;
    try {
      $httpClient.get(mkOpts(at.base, '/api/status', false, at.style), function (error, response, body) {
        if (called) return; called = true;
        var code = httpCode(response);
        var status = !error && code === 200 ? decode(body) : null;
        if (!status || !status.data || typeof status.data.turnstile_check !== 'boolean') {
          fails.push(at.label + ': ' + (error ? String(error).slice(0, 80) : ('HTTP ' + code + ' ' + String(body || '').slice(0, 60))));
          return tryStatus(i + 1);
        }
        if (status.data.turnstile_check) return finish('官网要求人机验证', '未发送密码。请点通知，在浏览器完成验证和登录。');
        console.log('[AgentRouter] /api/status ok via ' + at.label);
        doLogin(at);
      });
    } catch (e) {
      if (!called) { called = true; fails.push(at.label + ': throw ' + String(e).slice(0, 80)); tryStatus(i + 1); }
    }
  }
  var preQ = null;
  (function startFlow() {
    var sc = '', su = '', sb = '';
    try { sc = $persistentStore.read('agentrouter_cookie') || ''; su = $persistentStore.read('agentrouter_uid') || ''; sb = $persistentStore.read('agentrouter_base') || ''; } catch (_) {}
    if (!sc || !su || !sb) return tryStatus(0);
    $httpClient.get({ url: sb + '/api/user/self', headers: { Accept: 'application/json', 'User-Agent': UA, Cookie: sc, 'New-Api-User': su } }, function (e, r, b) {
      var self = !e && httpCode(r) === 200 ? decode(b) : null;
      if (self && self.data && typeof self.data.quota === 'number') { preQ = self.data.quota; console.log('[AgentRouter] pre-login balance ok: ' + preQ); }
      tryStatus(0);
    });
  })();
})();

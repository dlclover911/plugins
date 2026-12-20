/* Loon 版（dlclover 自用）：三段金额通知；账号密码可填插件参数，也可由 agentrouter-setup.js 存入本机存储。 */
var __QX_ARGS__ = { usePassword: true, useGithub: false, useLinuxdo: false, enabled: true, account: '', sitePassword: '[待填] 在这里填 AgentRouter 密码' };
/* ============================================================
 * 三平台兼容垫片（2026-11-30 为 QX 迁移添加）
 * - Loon / Egern(兼容模式): 本身就有 $httpClient / $persistentStore /
 *   $notification，本垫片直接跳过，原逻辑不变。
 * - Quantumult X: 没有上面三件套，本垫片用 $task.fetch / $prefs /
 *   $notify 把它们补出来；$argument 在 QX 没有参数注入，改用脚本
 *   顶部 __QX_ARGS__ 里写死的默认值（要改参数就改那一行）。
 * 注意: 垫片里给 $argument/$persistentStore 等赋值不能带 var——
 * var 声明会提升并遮蔽 Loon/Egern 注入的同名全局（2026-12-21 实测
 * Loon 里四者全变 undefined，抓取/签到静默失效），必须裸赋值挂全局。
 * 注意: QX 的 $prefs 与 Loon/Egern 的 $persistentStore 不互通，
 * 迁移后需要抓包的脚本要在 QX 里重新抓一次。
 * ============================================================ */
var __QX_ENV__ = (typeof $httpClient === 'undefined' && typeof $task !== 'undefined');
if (__QX_ENV__) {
  $argument = (typeof __QX_ARGS__ !== 'undefined' && __QX_ARGS__) ? __QX_ARGS__ : {};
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
  console.log('[AgentRouter] QX参数检查: account=' + ($argument.account ? '已读到' : '空') + ', password=' + (($argument.sitePassword && String($argument.sitePassword).indexOf('[待填]') !== 0) ? '已读到' : '空'));
  $persistentStore = {
    read: function (k) { var v = $prefs.valueForKey(k); return v == null ? null : v; },
    write: function (v, k) { return $prefs.setValueForKey(String(v), k); }
  };
  $notification = {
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
  $httpClient = { get: __mkFetch('GET'), post: __mkFetch('POST') };
}
/* ==================== 垫片结束，以下是原脚本 ==================== */
/* QX 专用版（2026-12-06 定版）：签到流程与原版完全一致，只改通知内容——
 * 登录成功后用新会话查 /api/user/self（签到后余额）和 /api/log/self
 * （今日签到记录，金额以日志为准），通知显示「签到前｜本次签到｜签到后」
 * 三段；签到前 = 签到后 − 日志金额。日志查不到时回退到与上次记录余额
 * 对比；都拿不到就只报当前余额，不虚构数字。每次运行把最新余额存入
 * agentrouter_last_quota 供回退对比。 */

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
    try { return JSON.parse(body); } catch (_) { return null; }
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
  try {
    if (!account) account = String($persistentStore.read('agentrouter_account') || '').trim();
    if (!password || password.indexOf('[待填]') === 0) password = String($persistentStore.read('agentrouter_sitePassword') || '');
  } catch (_) {}
  console.log('[AgentRouter] login try: account=' + account + ', password len=' + password.length);
  if (!account || !password) return finish('尚未填写站内账号或密码', '请在插件设置里填写 AgentRouter 站内账号和密码，或用 setup 链接保存一次。请勿填写 Google 邮箱的密码。');
  /* ---------- 余额与签到日志查询 ---------- */
  function money(q) { return '$' + (Number(q) / 500000).toFixed(2); }
  function parseBody(body) {
    if (body && typeof body === 'object') return body;
    try { return JSON.parse(body); } catch (_) { return null; }
  }
  function cookieFrom(responseHeaders) {
    if (!responseHeaders) return '';
    var raw = null;
    if (typeof responseHeaders.getAll === 'function') raw = responseHeaders.getAll('set-cookie');
    else {
      for (var k in responseHeaders) {
        if (String(k).toLowerCase() === 'set-cookie') { raw = responseHeaders[k]; break; }
      }
    }
    if (!raw) return '';
    var arr = Array.isArray(raw) ? raw : [raw];
    var jar = Object.create(null);
    arr.forEach(function (line) {
      String(line).split(/,(?=\s*[^;,\s=]+\s*=)/).forEach(function (c) {
        var seg = c.split(';')[0].trim();
        var eq = seg.indexOf('=');
        if (eq <= 0) return;
        var name = seg.substring(0, eq).trim();
        var expires = /;\s*expires\s*=\s*([^;]+)/i.exec(c);
        var deleted = /;\s*max-age\s*=\s*0(?:\s*;|\s*$)/i.test(c) ||
          (expires && !isNaN(Date.parse(expires[1])) && Date.parse(expires[1]) <= Date.now());
        jar[name] = deleted ? '' : seg;
      });
    });
    return Object.keys(jar).map(function (name) { return jar[name]; }).filter(Boolean).join('; ');
  }
  function sessionOptions(path, cookie, uid) {
    return { url: origin + path, timeout: 10000,
      headers: { Accept: 'application/json', Cookie: cookie || '', 'New-Api-User': uid, 'Cache-Control': 'no-cache' },
      insecure: false, 'auto-redirect': false, 'auto-cookie': false };
  }
  function fetchSelf(cookie, uid, done) {
    if (!cookie || !uid) return done(null);
    $httpClient.get(sessionOptions('/api/user/self', cookie, uid), function (error, response, body) {
      var result = !error && response && response.status === 200 ? parseBody(body) : null;
      var data = result && result.success === true && result.data;
      if (data && String(data.id) === uid && typeof data.quota === 'number' && isFinite(data.quota)) return done(data);
      return done(null);
    });
  }
  function fetchCheckinLog(cookie, uid, done) {
    if (!cookie || !uid) return done(null);
    $httpClient.get(sessionOptions('/api/log/self?p=0&page_size=20&type=0', cookie, uid), function (error, response, body) {
      var result = !error && response && response.status === 200 ? parseBody(body) : null;
      if (!result || result.success !== true) return done(null);
      var data = result.data;
      var items = Array.isArray(data) ? data : (data && (data.items || data.data)) || [];
      if (!Array.isArray(items)) return done(null);
      var now = new Date();
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it || typeof it.content !== 'string') continue;
        if (it.content.indexOf('签到') < 0) continue;
        var ts = Number(it.created_at) || 0;
        if (ts > 10000000000) ts = Math.floor(ts / 1000);
        if (!ts) continue;
        var d = new Date(ts * 1000);
        if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth() ||
            d.getDate() !== now.getDate()) continue;
        var amountQ = null;
        if (typeof it.quota === 'number' && it.quota > 0) amountQ = it.quota;
        else {
          var m = it.content.match(/[＄$]\s*([0-9]+(?:\.[0-9]+)?)/);
          if (m) amountQ = Math.round(Number(m[1]) * 500000);
        }
        console.log('[AgentRouter] today checkin log found: ' + it.content.slice(0, 80));
        return done({ amountQ: amountQ });
      }
      return done(null);
    });
  }
  function enrichAndFinish(ck, uid, checkedIn) {
    fetchSelf(ck, uid, function (data) {
      var nowQ = data ? data.quota : null;
      var lastQ = null;
      try {
        var rawQ = $persistentStore.read('agentrouter_last_quota');
        if (rawQ != null && rawQ !== '' && isFinite(Number(rawQ))) lastQ = Number(rawQ);
      } catch (_) {}
      if (nowQ !== null) {
        try { $persistentStore.write(String(nowQ), 'agentrouter_last_quota'); } catch (_) {}
      }
      fetchCheckinLog(ck, uid, function (entry) {
        if (entry && entry.amountQ !== null && nowQ !== null && nowQ - entry.amountQ >= 0) {
          return finish('签到成功',
            '签到前 ' + money(nowQ - entry.amountQ) + '｜本次签到 +' + money(entry.amountQ) +
            '｜签到后 ' + money(nowQ) + '（站点日志确认）');
        }
        if (entry) {
          return finish('签到成功',
            '今日签到奖励已到账（站点日志确认）。' + (nowQ !== null ? '当前余额 ' + money(nowQ) + '。' : ''));
        }
        if (checkedIn) {
          if (nowQ !== null && lastQ !== null && nowQ > lastQ) {
            return finish('签到成功',
              '签到前 ' + money(lastQ) + '（上次记录）｜本次 +' + money(nowQ - lastQ) + '｜签到后 ' + money(nowQ));
          }
          if (nowQ !== null) return finish('签到成功', 'AgentRouter 确认新增额度已到账。当前余额 ' + money(nowQ) + '。');
          return finish('签到成功', 'AgentRouter 确认新增额度已到账。');
        }
        return finish('登录成功，未确认新增额度',
          '站点没返回签到成功。可能今天已领取，请在官网看余额；若仍未到账，按官网说明先退出再重新登录。' +
          (nowQ !== null ? '当前余额 ' + money(nowQ) + '。' : ''));
      });
    });
  }
  /* ---------- 以下为原登录流程 ---------- */
  $httpClient.get(options('/api/status', false), function (error, response, body) {
    var status = !error && response && response.status === 200 ? decode(body) : null;
    if (!status || !status.data || typeof status.data.turnstile_check !== 'boolean') {
      return finish('无法确认站点登录状态', '未发送密码，请稍后在官网查看。');
    }
    if (status.data.turnstile_check) return finish('官网要求人机验证', '未发送密码。请点通知，在浏览器完成验证和登录。');
    var request = options('/api/user/login?turnstile=', true);
    request.body = JSON.stringify({ username: account, password: password });
    $httpClient.post(request, function (error, response, body) {
      if (error || !response) return finish('未确认签到结果', '连接失败，未自动重试。请先检查官网额度。');
      if (response.status === 429) return finish('触发站点限流', '未自动重试，请稍后在官网检查。');
      if (response.status !== 200) return finish('站点未受理登录', 'HTTP ' + Number(response.status) + '，请在官网检查。');
      console.log('[AgentRouter] login resp: HTTP ' + (response && response.status) + ' ' + String(body || '').slice(0, 220));
      var result = decode(body);
      if (!result || typeof result.success !== 'boolean') return finish('未确认签到结果', '响应不是预期格式，请在官网检查。');
      if (!result.success) return finish('登录未成功', '请在官网确认账号、密码或是否需要验证。');
      var checkedIn = !!(result.data && result.data.checked_in === true);
      var ck = cookieFrom(response.headers);
      var uid = result.data && result.data.id ? String(result.data.id) : '';
      if (!ck || !uid) {
        if (checkedIn) return finish('签到成功', 'AgentRouter 确认新增额度已到账。');
        return finish('登录成功，未确认新增额度', '站点没返回签到成功。可能今天已领取，请在官网看余额；若仍未到账，按官网说明先退出再重新登录。');
      }
      enrichAndFinish(ck, uid, checkedIn);
    });
  });
})();

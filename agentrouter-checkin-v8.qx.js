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
/* ==================== 垫片结束，以下为 2026-12-04 修复逻辑（v8） ==================== */
/* QX 移植版（2026-12-06，从 Egern 已验证的 egern8 移植，逻辑主体未动）：
 * 1) 完全没有存档会话时（QX 首次运行）跳过无意义的匿名注销，直接登录；
 *    注销只对真实旧会话执行。
 * 2) QX 抓取脚本 capture3 存的 uid 键名是 agentrouter_apiuser、且不存
 *    base：加载存档会话时补齐 uid，并把主站作为默认 base，让登录前
 *    预检（查日志 + 查余额）能用上抓到的会话。
 * 其余流程与 egern8 一致：先查日志确认今日是否已签（是则不发密码），
 * 否则注销旧会话后空会话重登，金额以站点日志为准、余额显示前后对比。 */
/* 原作 Minis。v7 修复：注销后空会话重登、新 Cookie 核验、零增长不报签到成功。
 * v8（2026-12-04 晚）新增：以站点日志为签到 ground truth——
 *   登录前先用旧会话查 /api/log/self 今日「每日签到成功」记录，有则直接报
 *   今日已签到并停止（不发密码）；登录后用新会话复查日志，查到今日记录才
 *   确认奖励到账（金额以日志为准，不受期间消费对余额差的干扰）；日志接口
 *   不可用时回退到原余额差逻辑。
 * 保留原 .plugin 的 Loon/QX/Egern 兼容格式；未做客户端真机运行验证。
 * 不操作 Safari 页面；不要把含本机密码的脚本或配置上传到公开仓库。 */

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
  var finished = false;
  var flowTimer = null;
  var retryTimer = null;
  function finish(title, detail) {
    if (finished) return;
    finished = true;
    if (typeof clearTimeout === 'function') {
      if (flowTimer !== null) clearTimeout(flowTimer);
      if (retryTimer !== null) clearTimeout(retryTimer);
    }
    console.log('[AgentRouter] ' + title);
    try { $notification.post('AgentRouter 签到', title, detail, consoleURL); } catch (_) {}
    $done();
  }
  // 单次请求有界；注销/登录结果不明确时停止，不自动重复发送密码。
  function send(method, request, callback) {
    if (finished) return;
    var called = false;
    var timer = null;
    function done(error, response, body) {
      if (called) return;
      called = true;
      if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer);
      if (!finished) callback(error, response, body);
    }
    if (typeof setTimeout === 'function') {
      timer = setTimeout(function () { done('request timeout', null, ''); }, 10000);
    }
    try { $httpClient[method](request, done); }
    catch (_) { done('request failed', null, ''); }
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
  if (!account || !password || password.indexOf('[待填]') === 0) return finish('尚未填写站内账号或密码', '仅在本机插件设置填写 AgentRouter 站内账号和密码，请勿填写 Google 邮箱的密码。');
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
  function deltaMoney(d) {
    var amount = Math.abs(Number(d)) / 500000;
    return (d >= 0 ? '+$' : '-$') + amount.toFixed(amount > 0 && amount < 0.005 ? 6 : 2);
  }
  function dumpNums(obj) {
    var out = [];
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) { var v = obj[k]; if (typeof v === 'number' || typeof v === 'boolean') out.push(k + '=' + v); }
    return out;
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
      // 兼容数组/合并字符串；Expires 日期中的逗号不能用作 Cookie 分隔符。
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
  function sessionOptions(at, path, json, cookie, uid) {
    var request = mkOpts(at.base, path, json, at.style === 'string' ? 'minimal' : at.style);
    request['auto-cookie'] = false;
    request['auto-redirect'] = false;
    // 显式设置空 Cookie，避免极简参数重新带上旧会话；登录后只用新返回的 Cookie。
    request.headers.Cookie = cookie || '';
    request.headers['Cache-Control'] = 'no-cache';
    if (uid) request.headers['New-Api-User'] = uid;
    return request;
  }
  function fetchSelf(at, cookie, uid, done) {
    if (!cookie || !uid) return done(null);
    function attempt(withUid) {
      var request = sessionOptions(at, '/api/user/self', false, cookie, withUid ? uid : '');
      send('get', request, function (error, response, body) {
        var result = !error && httpCode(response) === 200 ? decode(body) : null;
        var data = result && result.success === true && result.data;
        if (data && String(data.id) === uid && typeof data.quota === 'number' && isFinite(data.quota)) {
          return done(data);
        }
        if (httpCode(response) === 429 || !withUid) return done(null);
        attempt(false);
      });
    }
    attempt(true);
  }
  // 查站点日志里今天（设备本地日期）的签到记录：{amount: 美元或 null} / null。
  // done(entry, ok)：ok=false 表示日志接口不可用，调用方应回退到余额差逻辑。
  function fetchCheckinLog(at, cookie, uid, done) {
    if (!cookie || !uid) return done(null, false);
    var request = sessionOptions(at, '/api/log/self?p=0&page_size=20&type=0', false, cookie, uid);
    send('get', request, function (error, response, body) {
      var result = !error && httpCode(response) === 200 ? decode(body) : null;
      if (!result || result.success !== true) return done(null, false);
      var data = result.data;
      var items = Array.isArray(data) ? data : (data && (data.items || data.data)) || [];
      if (!Array.isArray(items)) return done(null, false);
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
        var amount = null;
        var m = it.content.match(/[＄$]\s*([0-9]+(?:\.[0-9]+)?)/);
        if (m) amount = Number(m[1]);
        else if (typeof it.quota === 'number' && it.quota > 0) amount = it.quota / 500000;
        console.log('[AgentRouter] today checkin log found: ' + it.content.slice(0, 80));
        return done({ amount: amount }, true);
      }
      return done(null, true);
    });
  }
  var preLogChecked = false;
  var preLogFound = null;
  var savedSession = { cookie: '', uid: '', base: '', account: '' };
  function clearSavedSession() {
    savedSession = { cookie: '', uid: '', base: '', account: '' };
    try {
      $persistentStore.write('', 'agentrouter_cookie');
      $persistentStore.write('', 'agentrouter_uid');
      $persistentStore.write('', 'agentrouter_base');
      $persistentStore.write('', 'agentrouter_session_account');
    } catch (_) {}
  }
  function sameAccount(data) {
    var wanted = account.toLowerCase();
    return (typeof data.username === 'string' && data.username.toLowerCase() === wanted) ||
      (typeof data.email === 'string' && data.email.toLowerCase() === wanted);
  }
  function logoutThenLogin(at, cookie, uid) {
    send('get', sessionOptions(at, '/api/user/logout', false, cookie, uid), function (error, response, body) {
      var result = !error && httpCode(response) === 200 ? decode(body) : null;
      if (!result || result.success !== true) {
        return finish('未确认退出登录', '未继续发送登录请求，请稍后重试或在官网检查。通道: ' + at.label);
      }
      clearSavedSession();
      console.log('[AgentRouter] logout confirmed; logging in with an empty session');
      doLogin(at);
    });
  }
  function refreshSession(at) {
    consoleURL = at.base + '/console';
    var s = savedSession;
    if (!s.cookie && !s.uid) {
      // QX 移植补丁：完全没有存档会话时无须匿名注销，直接空会话登录。
      console.log('[AgentRouter] no saved session; fresh login');
      return doLogin(at);
    }
    if (!s.cookie || !s.uid || s.base !== at.base ||
        (s.account && s.account.toLowerCase() !== account.toLowerCase())) {
      return logoutThenLogin(at, '', '');
    }
    fetchSelf(at, s.cookie, s.uid, function (data) {
      // 旧版本没有保存账号绑定，迁移时以 /self 的用户名或邮箱验证，避免串号。
      var bound = s.account && s.account.toLowerCase() === account.toLowerCase();
      var belongs = data && (bound || sameAccount(data));
      if (belongs) {
        preQ = data.quota;
        preUid = s.uid;
        console.log('[AgentRouter] pre-login balance verified');
      }
      if (!data && !bound) {
        return finish('无法核验旧会话', '旧会话尚未绑定账号，且身份查询失败；未继续注销或登录，请稍后重试。通道: ' + at.label);
      }
      // /self 暂时失败时，仍须注销已绑定的真实旧 Cookie，不能用匿名注销冒充。
      var logoutOld = bound || belongs;
      if (!belongs) return logoutThenLogin(at, logoutOld ? s.cookie : '', logoutOld ? s.uid : '');
      // 旧会话已核验属于本账号：先查今日签到日志，有记录就直接收工，不发密码。
      fetchCheckinLog(at, s.cookie, s.uid, function (entry, ok) {
        preLogChecked = ok;
        preLogFound = entry;
        if (entry) {
          return finish('今日已签到（日志确认）',
            '站点日志显示今日签到奖励' + (entry.amount != null ? ' $' + entry.amount.toFixed(2) : '') +
            ' 已到账，今天不用再登录签到。当前余额 ' + money(preQ) + '。通道: ' + at.label);
        }
        logoutThenLogin(at, logoutOld ? s.cookie : '', logoutOld ? s.uid : '');
      });
    });
  }
  function doLogin(at) {
    var request = sessionOptions(at, '/api/user/login?turnstile=', true, '', '');
    request.body = JSON.stringify({ username: account, password: password });
    send('post', request, function (error, response, body) {
      if (error || !response) return finish('未确认签到结果', '登录连接失败，未自动重试。请先检查官网额度。通道: ' + at.label);
      if (httpCode(response) === 429) return finish('触发站点限流', '未自动重试，请稍后在官网检查。');
      if (httpCode(response) !== 200) return finish('站点未受理登录', 'HTTP ' + httpCode(response) + '，请在官网检查。通道: ' + at.label);
      var result = decode(body);
      if (!result || typeof result.success !== 'boolean') return finish('未确认签到结果', '响应不是预期格式，请在官网检查。通道: ' + at.label);
      if (!result.success) return finish('登录未成功', '请在官网确认账号、密码或是否需要验证。通道: ' + at.label);
      console.log('[AgentRouter] login data numeric: ' + (dumpNums(result.data).join(', ') || 'none'));
      var checkedIn = !!(result.data && result.data.checked_in === true);
      var ck = cookieFrom(response.headers);
      var uid = result.data && result.data.id ? String(result.data.id) : '';
      if (!ck || !uid) return finish('登录响应缺少新会话', '没有取得新 Cookie 或用户 ID，未复用旧会话，也未确认奖励到账。通道: ' + at.label);
      fetchSelf(at, ck, uid, function (data) {
        if (!data) return finish('已重新登录，余额核验失败', '新会话未通过 /self 核验，未确认奖励到账。通道: ' + at.label);
        try {
          $persistentStore.write(ck, 'agentrouter_cookie');
          $persistentStore.write(uid, 'agentrouter_uid');
          $persistentStore.write(at.base, 'agentrouter_base');
          $persistentStore.write(account, 'agentrouter_session_account');
          $persistentStore.write(String(data.quota), 'agentrouter_last_quota');
        } catch (_) {}
        var nowQ = data.quota;
        var comparable = preQ !== null && preUid === uid;
        var increase = comparable ? nowQ - preQ : null;
        var bal = comparable ? '余额 ' + money(preQ) + ' → ' + money(nowQ) +
          '（本次净变化 ' + deltaMoney(increase) + '）' : '当前余额 ' + money(nowQ);
        // 先以站点日志为准：查到今日签到记录即确认到账，金额用日志里的数，
        // 不受登录前后期间消费对余额差的干扰。
        fetchCheckinLog(at, ck, uid, function (entry, ok) {
          if (entry) {
            var amt = entry.amount != null ? ' $' + entry.amount.toFixed(2) : '';
            if (preLogChecked && !preLogFound) {
              return finish('签到成功（日志确认）',
                '退出重登已触发今日签到，奖励' + amt + ' 已到账（站点日志）。' + bal + '。通道: ' + at.label);
            }
            return finish('今日签到已到账（日志确认）',
              '站点日志显示今日签到奖励' + amt + ' 已到账。' + bal + '。通道: ' + at.label);
          }
          // 日志里没有今日记录（或日志不可用）时回退余额差逻辑：
          // checked_in 与同一账号的本次余额增加同时成立，才确认成功。
          // 没有基线、余额不变、接口失败时，绝不反推或虚构奖励金额。
          if (checkedIn && increase !== null && increase > 0) {
            return finish('签到成功（余额已增加）', bal + '。已退出后重新登录。通道: ' + at.label);
          }
          var reason = ok ? '站点日志里也没有今日签到记录，可能签到未触发；请到官网退出后重新登录一次核对。' :
            (comparable ? '可能今日已领取，或期间存在消费；请到官网核对。' :
              '缺少同站同账号的登录前余额，无法确认本次奖励。');
          return finish('已重新登录，未确认新增额度', bal + '。' + reason + '通道: ' + at.label);
        });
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
        retryTimer = setTimeout(function () { if (!finished) tryStatus(0); }, 20000);
        return;
      }
      return finish('无法确认站点登录状态', '未发送密码。三轮重试均失败: ' + fails.join(' | '));
    }
    var at = attempts[i];
    var called = false;
    try {
      send('get', mkOpts(at.base, '/api/status', false, at.style), function (error, response, body) {
        if (called) return; called = true;
        var code = httpCode(response);
        var status = !error && code === 200 ? decode(body) : null;
        if (!status || status.success === false || !status.data || typeof status.data.turnstile_check !== 'boolean') {
          fails.push(at.label + ': ' + (error ? String(error).slice(0, 80) : ('HTTP ' + code + ' ' + String(body || '').slice(0, 60))));
          return tryStatus(i + 1);
        }
        if (status.data.turnstile_check) return finish('官网要求人机验证', '未发送密码。请点通知，在浏览器完成验证和登录。');
        console.log('[AgentRouter] /api/status ok via ' + at.label);
        refreshSession(at);
      });
    } catch (e) {
      if (!called) { called = true; fails.push(at.label + ': throw ' + String(e).slice(0, 80)); tryStatus(i + 1); }
    }
  }
  var preQ = null;
  var preUid = '';
  (function startFlow() {
    try {
      savedSession.cookie = $persistentStore.read('agentrouter_cookie') || '';
      savedSession.uid = $persistentStore.read('agentrouter_uid') || '';
      savedSession.base = $persistentStore.read('agentrouter_base') || '';
      savedSession.account = $persistentStore.read('agentrouter_session_account') || '';
    } catch (_) {}
    try {
      // QX 移植补丁：capture3 抓到的会话只存 cookie + agentrouter_apiuser。
      if (savedSession.cookie && !savedSession.uid) {
        savedSession.uid = $persistentStore.read('agentrouter_apiuser') || '';
      }
      if (savedSession.cookie && !savedSession.base) savedSession.base = origin;
    } catch (_) {}
    if (typeof setTimeout === 'function') {
      flowTimer = setTimeout(function () {
        finish('运行超时，未确认签到结果', '已停止后续请求。请先到官网检查余额，避免重复尝试。');
      }, 110000);
    }
    tryStatus(0);
  })();
})();

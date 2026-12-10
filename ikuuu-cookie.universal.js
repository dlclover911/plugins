/* QX/Loon/Egern 三平台兼容版，基于原脚本 + 兼容垫片，参数默认值在下一行改。 */
var __QX_ARGS__ = { notify: true };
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

/**
 * iKuuu Cookie 抓取（request + response 双模式）
 *
 * 2026-12-10 修复版（推翻 2026-12-03 智能续期的通知门槛）：
 *   12-03 版的问题：旧 CK 还剩 >24 小时时，就算退出重登抓到了新 CK，
 *   也被判定为「例行轮换」静默保存、不发通知。用户看不到任何反馈，
 *   会以为「打开网页刷新不了 Cookie / 脚本改坏了」。
 *   本版改法：
 *   1. 登录核心字段（auth / uid / key / session / remember_* / expire_in）
 *      只要变了就保存 + 立刻通知，通知里写清新到期时间，不再看旧 CK
 *      还剩多久。例行刷新核心没变仍静默（日志会写明到期时间没变）。
 *   2. 新增 response 模式：登录/访问时服务器若通过 Set-Cookie 下发
 *      新的登录 Cookie（退出重登那一刻就是走这条），直接从响应头
 *      合并保存，不必等下一次请求才抓到。
 *   3. 事实提醒（脚本改不了）：服务器的 expire_in 是登录那一刻写死的，
 *      单纯刷新页面服务器不会顺延，核心不会变。真续期必须在装了
 *      QX/Egern 的这台手机上退出登录再重新登录；在电脑浏览器上
 *      刷新/重登，只会更新电脑自己的 Cookie，手机存储不会跟着变。
 *
 * 参数：notify 是否发通知，默认 true
 * 存储键不变：ikuuu_org_cookie，签到脚本行为不变。
 */
(function () {
  "use strict";

  var COOKIE_KEY = "ikuuu_org_cookie";
  var LOGIN_COOKIE = /(?:^|;\s*)(?:auth|uid|key|session|remember_[^=;]*)=[^;]/i;
  var CORE_NAME = /^(?:auth|uid|key|session|remember_[^=]*|expire_in)$/i;

  var args = ($argument && typeof $argument === "object") ? $argument : {};
  var notifyEnabled = args.notify !== false;

  function notify(subtitle, content) {
    if (!notifyEnabled) return;
    try { $notification.post("iKuuu Cookie 抓取", subtitle, content); }
    catch (e) { console.log("[iKuuu] 通知发送失败：" + e); }
  }

  function expireTs(cookie) {
    var m = String(cookie || "").match(/expire_in=(\d{9,})/);
    return m ? Number(m[1]) * 1000 : 0;
  }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function expireText(cookie) {
    var ts = expireTs(cookie);
    if (!ts) return "";
    var left = ts - Date.now();
    var d = new Date(ts);
    var when = d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    if (left <= 0) return "已过期（" + when + "）";
    if (left >= 86400000) return "剩余 " + (Math.round(left / 86400000 * 10) / 10) + " 天（" + when + " 到期）";
    if (left >= 3600000) return "剩余 " + Math.round(left / 3600000) + " 小时（" + when + " 到期）";
    return "剩余 " + Math.max(1, Math.round(left / 60000)) + " 分钟（" + when + " 到期）";
  }

  function parsePairs(cookie) {
    var out = [], pairs = String(cookie || "").split(/;\s*/);
    for (var i = 0; i < pairs.length; i++) {
      var eq = pairs[i].indexOf("=");
      if (eq <= 0) continue;
      out.push({ name: pairs[i].slice(0, eq).trim(), value: pairs[i].slice(eq + 1).trim() });
    }
    return out;
  }
  function coreOf(cookie) {
    var pairs = parsePairs(cookie), core = [];
    for (var i = 0; i < pairs.length; i++)
      if (CORE_NAME.test(pairs[i].name)) core.push(pairs[i].name + "=" + pairs[i].value);
    core.sort();
    return core.join("; ");
  }
  function headerValue(headers, wanted) {
    if (!headers) return null;
    for (var k in headers) if (k && k.toLowerCase() === wanted) return headers[k];
    return null;
  }
  // 从 Set-Cookie（字符串或数组）里抽登录相关键值
  function pairsFromSetCookie(raw) {
    if (!raw) return [];
    var list = Array.isArray(raw) ? raw : String(raw).split(/,\s*(?=[A-Za-z0-9_\-]+=)/);
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var first = String(list[i]).split(";")[0].trim();
      var eq = first.indexOf("=");
      if (eq <= 0) continue;
      var name = first.slice(0, eq).trim();
      if (CORE_NAME.test(name)) out.push({ name: name, value: first.slice(eq + 1).trim() });
    }
    return out;
  }
  function mergeCookies(existing, updates) {
    var pairs = parsePairs(existing), idx = {};
    for (var i = 0; i < pairs.length; i++) idx[pairs[i].name.toLowerCase()] = i;
    for (var j = 0; j < updates.length; j++) {
      var key = updates[j].name.toLowerCase();
      if (key in idx) pairs[idx[key]].value = updates[j].value;
      else { idx[key] = pairs.length; pairs.push({ name: updates[j].name, value: updates[j].value }); }
    }
    var s = [];
    for (var k = 0; k < pairs.length; k++) s.push(pairs[k].name + "=" + pairs[k].value);
    return s.join("; ");
  }

  var existing = "";
  try { existing = String($persistentStore.read(COOKIE_KEY) || ""); } catch (e) {}

  function saveIfCoreChanged(cookie, source) {
    if (!cookie || !LOGIN_COOKIE.test(cookie)) {
      console.log("[iKuuu] " + source + "：未登录 Cookie，忽略");
      return false;
    }
    var newCore = coreOf(cookie), oldCore = coreOf(existing);
    if (oldCore && newCore === oldCore) {
      console.log("[iKuuu] " + source + "：登录核心没有变化，静默跳过。" +
        "当前到期：" + (expireText(cookie) || "未知") +
        "（刷新页面不会续期，续期需在本机退出后重新登录）");
      return false;
    }
    var saved = false;
    try { saved = $persistentStore.write(cookie, COOKIE_KEY); } catch (e) {
      console.log("[iKuuu] 保存 Cookie 失败：" + e);
    }
    if (saved) {
      var t = expireText(cookie);
      console.log("[iKuuu] " + source + "：已保存新登录 Cookie（" + cookie.length + " 字节），" + t);
      // 修复点：核心变了就通知，不再区分「救命更新 / 例行轮换」
      notify(oldCore ? "Cookie 已刷新" : "已获取登录 Cookie",
        (t ? t + "\n" : "") + "已覆盖旧 Cookie，签到会使用这份新 Cookie。");
      existing = cookie;
      return true;
    }
    console.log("[iKuuu] 写入本地存储失败");
    notify("Cookie 保存失败", "写入本地存储失败，请检查存储权限后重试。");
    return false;
  }

  // ---- response 模式：优先处理 Set-Cookie 里的新登录 Cookie ----
  var isResponse = (typeof $response !== "undefined" && $response);
  if (isResponse) {
    var updates = [];
    try { updates = pairsFromSetCookie(headerValue($response.headers, "set-cookie")); } catch (e) {
      console.log("[iKuuu] 读取 Set-Cookie 失败：" + e);
    }
    if (updates.length) {
      var merged = existing ? mergeCookies(existing, updates) : mergeCookies("", updates);
      saveIfCoreChanged(merged, "响应 Set-Cookie");
    } else {
      console.log("[iKuuu] 响应没有下发新的登录 Cookie");
    }
    return $done({});
  }

  // ---- request 模式：抓请求头里浏览器正在用的 Cookie ----
  var cookie = "";
  try { cookie = String(headerValue($request && $request.headers, "cookie") || "").trim(); }
  catch (e) { console.log("[iKuuu] 读取请求头失败：" + e); }

  if (!cookie) { console.log("[iKuuu] 本次请求没有 Cookie，跳过"); return $done({}); }
  saveIfCoreChanged(cookie, "请求头");
  $done({});
})();

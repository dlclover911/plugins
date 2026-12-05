/* QX/Loon/Egern 三平台兼容垫片（同本仓库其他脚本，说明见 jd-bean.universal.js） */
var __QX_ARGS__ = {};
var __QX_ENV__ = (typeof $httpClient === 'undefined' && typeof $task !== 'undefined');
if (__QX_ENV__) {
  var $argument = {};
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
  var $httpClient = { get: function () {}, post: function () {} };
}
/* ==================== 垫片结束，以下是正文 ==================== */

/**
 * 京东 Cookie 探针（临时诊断用，抓到正式抓取点后删除）
 *
 * 作用：宽网挂在 api.m.jd.com / me-api.jd.com 的全部请求上，
 * 只有当请求头 Cookie 里真的带 pt_key + pt_pin 时才弹窗报告
 * 「域名 + 路径 + functionId」，其余时候完全沉默。
 * 只报路径信息，绝不报 Cookie 内容。同一路径只报一次（去重存 jd_probe_seen）。
 *
 * 用法：在京东 App 里逛一圈（首页刷新、我的、京豆页、签到页各停几秒），
 * 把弹出来的每条路径发给开发者，据此修正正式抓取点。
 */
(function () {
  "use strict";

  var SEEN_KEY = "jd_probe_seen";

  if (typeof $request === "undefined" || !$request) { $done({}); return; }
  var headers = $request.headers || {};
  var cookie = headers["Cookie"] || headers["cookie"] || "";
  if (!cookie || cookie.indexOf("pt_key=") < 0 || cookie.indexOf("pt_pin=") < 0) {
    $done({}); return;
  }

  var url = $request.url || "";
  var m = url.match(/^https?:\/\/([^\/]+)(\/[^?]*)/);
  var host = m ? m[1] : "";
  var path = m ? m[2] : url;

  // functionId 可能在 URL 查询串里，也可能在 POST body 里，两处都找
  var fid = "";
  var fm = url.match(/[?&]functionId=([\w]+)/);
  if (fm) fid = fm[1];
  if (!fid && typeof $request.body === "string" && $request.body) {
    var bm = $request.body.match(/functionId["'=:\s]+([\w]+)/);
    if (bm) fid = bm[1];
  }

  var label = host + path + (fid ? "  functionId=" + fid : "  (无 functionId)");

  var seen = [];
  try { seen = JSON.parse($persistentStore.read(SEEN_KEY) || "[]"); } catch (e) {}
  if (seen.indexOf(label) >= 0) { $done({}); return; }
  seen.push(label);
  $persistentStore.write(JSON.stringify(seen), SEEN_KEY);

  console.log("[JD-Probe] carrier: " + label);
  try {
    $notification.post("京东探针: 抓到带 pt_key 的请求", label, "把这一条发给开发者");
  } catch (e) {}
  $done({});
})();

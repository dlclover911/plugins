/*
 * PingMe 抓参 —— QX 版（2026-11-30），对应原 Egern pingme_capture.js
 * 用法: 在 QX 里启用下面这条 rewrite 后打开 PingMe App 触发一次余额查询，
 * 抓到后会通知，之后可把 rewrite 关掉。
 *   ^https:\/\/api\.pingmeapp\.net\/app\/queryBalanceAndBonus url script-request-header <本脚本>
 * 存储 key 与签到脚本相同: pingme_capture_v3
 */
const ckKey = 'pingme_capture_v3';
(function () {
  var url = $request.url || '';
  if (url.indexOf('/app/queryBalanceAndBonus') === -1) { $done({}); return; }
  var headers = {};
  var h = $request.headers || {};
  Object.keys(h).forEach(function (k) { headers[k.toLowerCase()] = h[k]; });
  var params = {};
  var idx = url.indexOf('?');
  if (idx !== -1) {
    url.substring(idx + 1).split('&').forEach(function (pair) {
      var kv = pair.split('=');
      var k = ''; var v = '';
      try { k = decodeURIComponent(kv[0] || ''); v = decodeURIComponent(kv.slice(1).join('=') || ''); } catch (e) {}
      if (k) params[k] = v;
    });
  }
  $prefs.setValueForKey(JSON.stringify({ url: url, paramsRaw: params, headers: headers }), ckKey);
  $notify('✅ PingMe 获取成功', '', '现在可以关闭抓参了');
  $done({});
})();

/*
 * PingMe 抓参 —— QX 版（2026-11-30，dlclover 智能版），对应原 Egern pingme_capture.js
 * 用法: 在 QX 里启用下面这条 rewrite 后打开 PingMe App 触发一次余额查询。
 * 智能比对: 与已存参数 (去掉每次都变的 sign/signDate 后) 相同则静默跳过,
 * 不再每次打开 App 都弹窗; 只有参数真的变了才存储并通知一次。
 * 因此这条 rewrite 可以一直开着, 不用手动开关。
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
  var stable = function (o) {
    var c = {};
    Object.keys(o || {}).forEach(function (k) { if (k !== 'sign' && k !== 'signDate') c[k] = o[k]; });
    return JSON.stringify(c);
  };
  var oldRaw = $prefs.valueForKey(ckKey);
  if (oldRaw) {
    try {
      var oldCap = JSON.parse(oldRaw);
      if (stable(oldCap.paramsRaw) === stable(params)) { $done({}); return; }
    } catch (e) {}
  }
  $prefs.setValueForKey(JSON.stringify({ url: url, paramsRaw: params, headers: headers }), ckKey);
  $notify('✅ PingMe 获取成功', '', '参数已更新并保存，平时不用管它');
  $done({});
})();

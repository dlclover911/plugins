/*
 * AgentRouter 登录态抓取 v3 —— QX 专用
 * v3: 大小写不敏感地扫描全部请求头找 New-Api-User, 并把请求头
 * 名称列表打进日志用于确诊 (只打名称, 不打值)。
 */
(function () {
  var h = $request.headers || {};
  var cookie = '', apiUser = '', keys = [];
  Object.keys(h).forEach(function (k) {
    keys.push(k);
    var lk = k.toLowerCase();
    if (lk === 'cookie') cookie = h[k];
    if (lk === 'new-api-user') apiUser = h[k];
  });
  console.log('[AgentRouter] headers: ' + keys.join(','));
  if (cookie && String(cookie).indexOf('session') >= 0) {
    var old = $prefs.valueForKey('agentrouter_cookie') || '';
    var oldU = $prefs.valueForKey('agentrouter_apiuser') || '';
    if (old !== cookie || String(apiUser) !== oldU) {
      $prefs.setValueForKey(cookie, 'agentrouter_cookie');
      if (apiUser) $prefs.setValueForKey(String(apiUser), 'agentrouter_apiuser');
      console.log('[AgentRouter] saved: cookie len=' + String(cookie).length + ', apiUser=' + (apiUser || 'STILL-NONE'));
      $notify('AgentRouter 登录态已抓取', '', apiUser ? 'cookie 和用户ID都齐了, 可以运行签到' : '只抓到 cookie, 还缺用户ID, 把日志发我看');
    }
  }
  $done({});
})();

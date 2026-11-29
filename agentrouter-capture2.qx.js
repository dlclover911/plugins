/*
 * AgentRouter 登录态抓取 v2 —— QX 专用
 * v1 的问题: 对所有 /api/ 请求都存 cookie, 公开接口 (如 /api/status)
 * 会下发游客 session, 可能把真正的登录态覆盖掉。
 * v2 只在 /api/user/ 这类登录后接口上抓, 并弹窗确认。
 */
(function () {
  var h = $request.headers || {};
  var cookie = h['Cookie'] || h['cookie'] || '';
  var apiUser = h['New-Api-User'] || h['new-api-user'] || '';
  if (cookie && cookie.indexOf('session') >= 0) {
    var old = $prefs.valueForKey('agentrouter_cookie') || '';
    if (old !== cookie) {
      $prefs.setValueForKey(cookie, 'agentrouter_cookie');
      if (apiUser) $prefs.setValueForKey(String(apiUser), 'agentrouter_apiuser');
      console.log('[AgentRouter] cookie saved, len=' + cookie.length + ', apiUser=' + (apiUser || 'none'));
      $notify('AgentRouter 登录态已抓取', '', '现在可以运行签到任务了');
    }
  }
  $done({});
})();

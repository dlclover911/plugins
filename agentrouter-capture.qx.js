/*
 * AgentRouter 登录态抓取 —— QX 专用
 * 把 agentrouter.org 网页版请求里的 session cookie 存进 QX 本地
 * 存储 ($prefs), 供 cookie 版签到脚本使用。
 * 用法: QX 开着 + MITM 包含 agentrouter.org 时, 在浏览器打开
 * agentrouter.org 控制台随便点几下 (令牌/个人中心等会发 API 的
 * 页面), 抓到后日志会打印 [AgentRouter] cookie saved。
 * 只存本机, 不外传。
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
      console.log('[AgentRouter] cookie saved (len=' + cookie.length + ')');
    }
  }
  $done({});
})();

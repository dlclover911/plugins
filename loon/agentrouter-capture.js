/*
 * AgentRouter 登录态抓取 —— Loon 版
 * 打开 agentrouter.org 并正常访问控制台时，把 Cookie 与 New-Api-User
 * 存入 Loon 本机存储（agentrouter_cookie / agentrouter_apiuser）。
 * 只读请求头，不修改请求；日志只打头名称，不打值。
 */
(function () {
  var h = ($request && $request.headers) || {};
  var cookie = '', apiUser = '', keys = [];
  Object.keys(h).forEach(function (k) {
    keys.push(k);
    var lk = k.toLowerCase();
    if (lk === 'cookie') cookie = h[k];
    if (lk === 'new-api-user') apiUser = h[k];
  });
  console.log('[AgentRouter] headers: ' + keys.join(','));
  if (cookie && String(cookie).indexOf('session') >= 0) {
    var old = $persistentStore.read('agentrouter_cookie') || '';
    var oldU = $persistentStore.read('agentrouter_apiuser') || '';
    if (old !== cookie || String(apiUser) !== oldU) {
      $persistentStore.write(String(cookie), 'agentrouter_cookie');
      if (apiUser) $persistentStore.write(String(apiUser), 'agentrouter_apiuser');
      console.log('[AgentRouter] saved: cookie len=' + String(cookie).length + ', apiUser=' + (apiUser || 'STILL-NONE'));
      // 通知去重（2026-12-21）：站点每请求轮换 cookie 字段，整串比对会连弹。
      // 只在用户ID变化、或距上次通知超过 6 小时时通知，其余静默保存。
      var lastTs = Number($persistentStore.read('agentrouter_capture_notify_ts') || 0);
      var lastU = $persistentStore.read('agentrouter_capture_notify_user') || '';
      if (String(apiUser) !== lastU || Date.now() - lastTs > 6 * 3600 * 1000) {
        $persistentStore.write(String(Date.now()), 'agentrouter_capture_notify_ts');
        $persistentStore.write(String(apiUser), 'agentrouter_capture_notify_user');
        $notification.post('AgentRouter 登录态已抓取', '', apiUser ? 'cookie 和用户ID都齐了, 可以运行签到' : '只抓到 cookie, 还缺用户ID, 把日志发我看');
      }
    }
  }
  $done({});
})();

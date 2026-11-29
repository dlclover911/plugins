/*
 * AgentRouter 签到 (cookie 版) v2 —— QX 专用
 * v2 增加诊断日志: 登录态检查的 HTTP 状态与响应片段会写进 Logs。
 */
(function () {
  var TAG = 'AgentRouter 签到';
  var BASE = 'https://agentrouter.org';
  var cookie = $prefs.valueForKey('agentrouter_cookie') || '';
  var apiUser = $prefs.valueForKey('agentrouter_apiuser') || '';
  function done(title, body) { $notify(TAG, title, body || ''); console.log('[AgentRouter] ' + title + (body ? ' | ' + body : '')); $done(); }
  if (!cookie) return done('还没抓到登录态', '先开着 QX 在浏览器打开 agentrouter.org 控制台点几下');
  console.log('[AgentRouter] cookie len=' + cookie.length + ', apiUser=' + (apiUser || 'none'));
  var headers = { 'Cookie': cookie, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15' };
  if (apiUser) headers['New-Api-User'] = apiUser;
  function self() {
    return $task.fetch({ url: BASE + '/api/user/self', method: 'GET', headers: headers }).then(function (r) {
      console.log('[AgentRouter] /api/user/self -> ' + r.statusCode + ' ' + String(r.body || '').slice(0, 160));
      try { var j = JSON.parse(r.body); return (j && j.success && j.data) ? j.data : null; } catch (e) { return null; }
    }, function (e) { console.log('[AgentRouter] self fetch error'); return null; });
  }
  self().then(function (before) {
    if (!before) return done('登录态已失效', '把这次的 Logs 截图发我, 里面有站点原话');
    var quotaBefore = before.quota;
    $task.fetch({ url: BASE + '/api/user/checkin', method: 'POST', headers: headers, body: '{}' }).then(function (r) {
      console.log('[AgentRouter] POST /api/user/checkin -> ' + r.statusCode + ' ' + String(r.body || '').slice(0, 200));
      var msg = '', okFlag = false;
      try { var j = JSON.parse(r.body); msg = (j && j.message) || ''; okFlag = !!(j && j.success); } catch (e) {}
      self().then(function (after) {
        var quotaAfter = after ? after.quota : quotaBefore;
        var diff = quotaAfter - quotaBefore;
        console.log('[AgentRouter] quota ' + quotaBefore + ' -> ' + quotaAfter);
        if (diff > 0) return done('签到成功', '额度增加 ' + diff + ' (现 ' + quotaAfter + ')');
        if (okFlag) return done('签到接口已受理', msg || '额度暂未变化, 可能今天已签');
        return done('签到接口未受理', (r.statusCode + ' ' + msg).trim() || '看日志里的接口返回');
      });
    }, function () { return done('签到请求失败', '网络错误, 看日志'); });
  });
})();

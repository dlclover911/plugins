/*
 * AgentRouter 签到 (cookie 版) —— QX 专用
 * 不用账号密码, 用抓到的网页登录态 cookie 调签到接口。
 * 依赖: 先用 agentrouter-capture.qx.js 抓到 cookie。
 * 流程: /api/user/self 看额度 -> POST /api/user/checkin ->
 *       再看额度, 用额度变化确认是否真的到账; 全程打日志。
 */
(function () {
  var TAG = 'AgentRouter 签到';
  var BASE = 'https://agentrouter.org';
  var cookie = $prefs.valueForKey('agentrouter_cookie') || '';
  var apiUser = $prefs.valueForKey('agentrouter_apiuser') || '';
  function done(title, body) { $notify(TAG, title, body || ''); console.log('[AgentRouter] ' + title + (body ? ' | ' + body : '')); $done(); }
  if (!cookie) return done('还没抓到登录态', '先开着 QX 在浏览器打开 agentrouter.org 控制台点几下, 抓到 cookie 后再运行');
  var headers = { 'Cookie': cookie, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15' };
  if (apiUser) headers['New-Api-User'] = apiUser;
  function self() {
    return $task.fetch({ url: BASE + '/api/user/self', method: 'GET', headers: headers }).then(function (r) {
      try { var j = JSON.parse(r.body); return (j && j.success && j.data) ? j.data : null; } catch (e) { return null; }
    }, function () { return null; });
  }
  self().then(function (before) {
    if (!before) return done('登录态已失效', 'cookie 不能用了, 重新在浏览器打开控制台抓一次');
    var quotaBefore = before.quota;
    console.log('[AgentRouter] self ok, quota=' + quotaBefore);
    $task.fetch({ url: BASE + '/api/user/checkin', method: 'POST', headers: headers, body: '{}' }).then(function (r) {
      console.log('[AgentRouter] POST /api/user/checkin -> ' + r.statusCode + ' ' + String(r.body || '').slice(0, 200));
      var msg = '';
      try { var j = JSON.parse(r.body); msg = (j && (j.message || '')) || ''; var okFlag = j && j.success; } catch (e) { var okFlag = false; }
      self().then(function (after) {
        var quotaAfter = after ? after.quota : quotaBefore;
        var diff = quotaAfter - quotaBefore;
        console.log('[AgentRouter] quota ' + quotaBefore + ' -> ' + quotaAfter);
        if (diff > 0) return done('签到成功', '额度增加 ' + diff + ' (现 ' + quotaAfter + ')');
        if (okFlag) return done('签到接口已受理', msg || '额度暂未变化, 可能稍后到账或今天已签');
        return done('签到接口未受理', (r.statusCode + ' ' + msg).trim() || '看日志里的接口返回');
      });
    }, function (e) { return done('签到请求失败', '网络错误, 看日志'); });
  });
})();

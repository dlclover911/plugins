/*
 * AgentRouter 凭据保存 —— Loon 版一次性设置脚本
 * 用法（只需一次，Safari 无痕窗口打开，换成自己的账号密码）：
 *   https://agentrouter.org/loon-setup?account=你的邮箱&sitePassword=你的密码
 * 收到「AgentRouter 凭据已保存」通知即完成；网页显示 404 是正常的。
 * 凭据只存 Loon 本机存储，不进配置、不进仓库。也可以直接填插件参数，二选一。
 */
(function () {
  var url = ($request && $request.url) || '';
  function q(name) {
    var m = url.match(new RegExp('[?&]' + name + '=([^&]*)'));
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  var account = q('account');
  var password = q('sitePassword');
  if (account && password) {
    $persistentStore.write(account, 'agentrouter_account');
    $persistentStore.write(password, 'agentrouter_sitePassword');
    $notification.post('AgentRouter 凭据已保存', '', '现在可以运行 AgentRouter 签到任务了');
    console.log('[AgentRouter] credentials saved to persistentStore');
  } else {
    $notification.post('AgentRouter 凭据保存失败', '', '链接里缺少 account 或 sitePassword 参数');
    console.log('[AgentRouter] setup failed: missing params');
  }
  $done({});
})();

/*
 * AgentRouter 凭据保存 —— QX 专用一次性设置脚本
 * 原理: QX 没有参数输入界面, 本脚本借一条重写把账号密码存进
 * QX 本地存储 ($prefs), 签到脚本运行时从 $prefs 读取。
 * 用法 (只需一次):
 *   1. QX 配置里启用下面这条重写, 且 MITM 包含 agentrouter.org:
 *      ^https://agentrouter\.org/qx-setup\? url script-request-header <本脚本>
 *   2. 用 Safari 无痕窗口打开 (把邮箱和密码换成你自己的):
 *      https://agentrouter.org/qx-setup?account=你的邮箱&sitePassword=你的密码
 *   3. 收到「AgentRouter 凭据已保存」通知即完成, 之后可关掉这条重写。
 *      打开后网页显示 404 是正常的 (站点没有这个页面, 参数在
 *      请求发出前就已经被脚本存下了)。
 * 凭据只存在本机 QX 存储里, 不进配置、不进仓库。
 */
(function () {
  var url = $request.url || '';
  function q(name) {
    var m = url.match(new RegExp('[?&]' + name + '=([^&]*)'));
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  var account = q('account');
  var password = q('sitePassword');
  if (account && password) {
    $prefs.setValueForKey(account, 'agentrouter_account');
    $prefs.setValueForKey(password, 'agentrouter_sitePassword');
    $notify('AgentRouter 凭据已保存', '', '现在可以运行 AgentRouter 签到任务了');
    console.log('[AgentRouter] credentials saved to $prefs');
  } else {
    $notify('AgentRouter 凭据保存失败', '', '链接里缺少 account 或 sitePassword 参数');
    console.log('[AgentRouter] setup failed: missing params');
  }
  $done({});
})();

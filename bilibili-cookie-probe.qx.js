/*
 * Bilibili 登录 cookie 探针 —— QX 临时诊断用
 * 挂在 bilibili API 域名上, 逐个检查请求的 Cookie 头,
 * 只有当某个请求真的带着 DedeUserID+SESSDATA 时才弹窗报告
 * 它的路径 (只报路径, 不报 cookie 内容), 其余时候完全沉默。
 * 找到抓取点后即可删除本探针。
 */
(function () {
  var h = $request.headers || {};
  var cookie = h['Cookie'] || h['cookie'] || '';
  if (cookie && cookie.indexOf('DedeUserID=') >= 0 && cookie.indexOf('SESSDATA=') >= 0) {
    var url = $request.url || '';
    var m = url.match(/^https?:\/\/[^\/]+(\/[^?]*)/);
    var path = m ? m[1] : url;
    var seen = [];
    try { seen = JSON.parse($prefs.valueForKey('bili_probe_seen') || '[]'); } catch (e) {}
    if (seen.indexOf(path) < 0) {
      seen.push(path);
      $prefs.setValueForKey(JSON.stringify(seen), 'bili_probe_seen');
      console.log('[BiliProbe] carrier: ' + path);
      $notify('B站探针: 抓到带登录cookie的请求', path, '把这个路径截图发我');
    }
  }
  $done({});
})();

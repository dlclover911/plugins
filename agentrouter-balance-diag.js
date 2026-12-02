(function () {
  'use strict';
  var BASES = ['https://ps.air-outer.com', 'https://agentrouter.org'];
  var UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  var args = typeof $argument !== 'undefined' ? $argument : {};
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch (_) { args = {}; } }
  if (!args || typeof args !== 'object' || Array.isArray(args)) args = {};
  var account = typeof args.account === 'string' ? args.account.trim() : '';
  var password = typeof args.sitePassword === 'string' ? args.sitePassword : '';
  function finish(title, detail) {
    console.log('[AR-Balance] ' + title + ' :: ' + detail);
    try { $notification.post('AgentRouter 余额诊断', title, detail, 'https://agentrouter.org/console'); } catch (_) {}
    $done();
  }
  if (!account || !password) return finish('未填账号密码', '在诊断插件里填本站账号和密码，只开邮箱或用户名登录。');
  function code(r) { return r ? (Number(r.status || r.statusCode || 0) || 0) : 0; }
  function decode(b) { if (b && typeof b === 'object') return b; try { return JSON.parse(b); } catch (_) { return null; } }
  function dumpNums(obj) {
    var out = [];
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) {
      var v = obj[k];
      if (typeof v === 'number' || typeof v === 'boolean') out.push(k + '=' + v);
    }
    return out;
  }
  function cookieFrom(headers) {
    if (!headers) return '';
    var raw = null;
    for (var k in headers) { if (String(k).toLowerCase() === 'set-cookie') { raw = headers[k]; break; } }
    if (!raw) return '';
    var arr = Array.isArray(raw) ? raw : [raw];
    var parts = [];
    arr.forEach(function (c) { var seg = String(c).split(';')[0].trim(); if (seg) parts.push(seg); });
    return parts.join('; ');
  }
  function money(q) { return '$' + (Number(q) / 500000).toFixed(2); }
  function tryBase(i) {
    if (i >= BASES.length) return finish('诊断失败', '两个域名登录均失败，详见日志。');
    var base = BASES[i];
    var loginReq = {
      url: base + '/api/user/login?turnstile=',
      headers: { Accept: 'application/json', 'User-Agent': UA, 'Content-Type': 'application/json', Origin: base, Referer: base + '/login' },
      body: JSON.stringify({ username: account, password: password })
    };
    $httpClient.post(loginReq, function (error, response, body) {
      var result = !error && code(response) === 200 ? decode(body) : null;
      if (!result || !result.success) {
        console.log('[AR-Balance] login failed at ' + base + ': ' + (error ? String(error).slice(0, 100) : ('HTTP ' + code(response) + ' ' + String(body || '').slice(0, 80))));
        return tryBase(i + 1);
      }
      var lines = [];
      lines.push('通道: ' + base);
      lines.push('checked_in: ' + (result.data && result.data.checked_in));
      lines.push('登录data数值字段: ' + (dumpNums(result.data).join(', ') || '无'));
      var ck = cookieFrom(response.headers);
      lines.push('拿到Cookie: ' + (ck ? '是' : '否'));
      var selfReq = { url: base + '/api/user/self', headers: { Accept: 'application/json', 'User-Agent': UA, Cookie: ck } };
      $httpClient.get(selfReq, function (e2, r2, b2) {
        var self = !e2 && code(r2) === 200 ? decode(b2) : null;
        if (self && self.data) {
          lines.push('self数值字段: ' + (dumpNums(self.data).join(', ') || '无'));
          if (typeof self.data.quota === 'number') lines.push('当前余额 quota=' + self.data.quota + ' (约 ' + money(self.data.quota) + ')');
          if (typeof self.data.used_quota === 'number') lines.push('已用 used_quota=' + self.data.used_quota + ' (约 ' + money(self.data.used_quota) + ')');
        } else {
          lines.push('self请求失败: ' + (e2 ? String(e2).slice(0, 100) : ('HTTP ' + code(r2) + ' ' + String(b2 || '').slice(0, 80))));
        }
        finish('诊断完成', lines.join('\n'));
      });
    });
  }
  tryBase(0);
})();

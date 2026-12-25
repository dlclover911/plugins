/* QX/Loon/Egern 三平台兼容版，参数默认值在下一行改。 */
var __QX_ARGS__ = { notify: true, doTasks: false };
/* ============================================================
 * 三平台兼容垫片（沿用本仓库其他签到脚本的写法）
 * - Loon / Egern(兼容模式): 本身就有 $httpClient / $persistentStore /
 *   $notification，本垫片直接跳过。
 * - Quantumult X: 用 $task.fetch / $prefs / $notify 补出三件套；
 *   $argument 在 QX 没有参数注入，改用顶部 __QX_ARGS__ 的默认值。
 * 注意: QX 的 $prefs 与 Loon/Egern 的 $persistentStore 不互通，
 * 迁移后需要在 QX 里重新抓一次 Cookie。
 * ============================================================ */
var __QX_ENV__ = (typeof $httpClient === 'undefined' && typeof $task !== 'undefined');
if (__QX_ENV__) {
  var $argument = (typeof __QX_ARGS__ !== 'undefined' && __QX_ARGS__) ? __QX_ARGS__ : {};
  var $persistentStore = {
    read: function (k) { var v = $prefs.valueForKey(k); return v == null ? null : v; },
    write: function (v, k) { return $prefs.setValueForKey(String(v), k); }
  };
  var $notification = {
    post: function (t, s, b, u) {
      var opt = {};
      if (typeof u === 'string' && u) opt['open-url'] = u;
      else if (u && typeof u === 'object') opt = u;
      $notify(t, s || '', b || '', opt);
    }
  };
  var __mkFetch = function (method) {
    return function (opts, cb) {
      if (typeof opts === 'string') opts = { url: opts };
      var o = { url: opts.url, method: method, headers: opts.headers || {} };
      if (opts.body != null) o.body = opts.body;
      if (opts.node) o.policy = String(opts.node);
      if (opts['auto-redirect'] === false) o.redirection = false;
      $task.fetch(o).then(function (r) {
        cb(null, { status: r.statusCode, headers: r.headers || {} }, r.body == null ? '' : r.body);
      }, function (e) {
        cb((e && e.error) ? e.error : String(e), null, '');
      });
    };
  };
  var $httpClient = { get: __mkFetch('GET'), post: __mkFetch('POST') };
}
/* ==================== 垫片结束，以下是正文 ==================== */

/**
 * 京东京豆签到（抓取 + 签到同一文件，沿用 NobyDa JD_DailyBonus 的双模式结构）
 *
 * 接口依据（2026-10 社区青龙脚本 jd_daily.py 实测校准，本脚本据此移植）：
 *   - 签到：signBeanIndex 查状态 → signBeanAct 执行，appid=ld，
 *     POST client.action，form 体 body=<json>&build=167728，无需 h5st；
 *   - 可选赚京豆：beanHomeIconDoTask（逛首页）+ beanTaskList / beanDoTask，
 *     同样无需 h5st，但高频会触发风控软限流（VH304 / TI120），默认关闭。
 *   - 京喜签到、京东超市、东东农场/牧场的新接口已转 h5st 签名，本脚本不做。
 *
 * 抓取模式（http-request）：2026-12-06 探针实测，当前京东 App 的 pt_key
 *   由权益中心 / 组件加载 / 首页楼层等请求携带（bff_rights_center_index、
 *   comp_data_load、queryFloorDataForColor 等，见正文白名单），老版的
 *   signBean / GetJDUserInfoUnion 路径 App 已不走。从这些请求的 Cookie
 *   头里取 pt_key + pt_pin 保存。比对只认 pt_key：
 *   没变静默跳过；首次抓到或 pt_key 真变了才通知一次（可常开）。
 *
 * 签到模式（cron / generic）：读已存 Cookie 执行签到。
 *   「今日已签到」是状态不是错误，不会误报 Cookie 失效；
 *   只有接口明确返回未登录时才提示重新抓取。
 *
 * 参数（插件 [Argument] 传入）：
 *   notify   是否发通知，默认 true
 *   doTasks  是否顺带做「赚京豆」浏览类任务，默认 false
 *
 * 存储键：jd_bean_cookie（整串只存 pt_key + pt_pin 两项）
 * 需要 MitM：api.m.jd.com, me-api.jd.com
 */
(function () {
  "use strict";

  var COOKIE_KEY = "jd_bean_cookie";
  // UA 与 api() 里的 client=android / osVersion=31 对齐，避免指纹矛盾
  var UA = "Mozilla/5.0 (Linux; Android 12; Pixel 6 Build/SP2A.220505.002; wv) " +
           "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 " +
           "Chrome/100.0.4896.127 Mobile Safari/537.36";

  var args = (typeof $argument !== "undefined" && $argument && typeof $argument === "object") ? $argument : {};
  var notifyEnabled = args.notify !== false && args.notify !== "false";
  var doTasks = args.doTasks === true || args.doTasks === "true";

  function notify(subtitle, content) {
    if (!notifyEnabled) return;
    try { $notification.post("京东京豆签到", subtitle, content); }
    catch (e) { console.log("[JD] 通知发送失败：" + e); }
  }

  function pick(cookie, name) {
    var m = String(cookie || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
    return m ? m[1] : "";
  }

  /* ================= 抓取模式 ================= */
  // 抓取点（2026-12-06 探针实测修正）：当前京东 App 不再走 signBean /
  // GetJDUserInfoUnion 老路径，pt_key 实际由下面这批请求携带；
  // functionId 可能在 URL 查询串里，也可能在 POST body 里，两处都认。
  // 插件侧宽网匹配 api.m.jd.com / me-api.jd.com，这里按白名单过滤。
  var CAPTURE_FIDS = ["signBeanIndex", "signBeanAct",
    "bff_rights_center_index", "bff_rightsCenter_activity",
    "comp_data_load", "queryFloorDataForColor", "common_task_list"];

  if (typeof $request !== "undefined" && $request && $request.headers) {
    var reqUrl = $request.url || "";
    var fid = "";
    var fm = reqUrl.match(/[?&]functionId=([\w]+)/);
    if (fm) fid = fm[1];
    if (!fid && typeof $request.body === "string" && $request.body) {
      var bm = $request.body.match(/functionId["'=:\s]+([\w]+)/);
      if (bm) fid = bm[1];
    }
    var fidOk = CAPTURE_FIDS.indexOf(fid) >= 0 ||
                reqUrl.indexOf("GetJDUserInfoUnion") >= 0;
    if (!fidOk) { $done({}); return; }

    var headers = $request.headers || {};
    var rawCookie = headers["Cookie"] || headers["cookie"] || "";
    var ptKey = pick(rawCookie, "pt_key");
    var ptPin = pick(rawCookie, "pt_pin");
    if (!ptKey || !ptPin) { $done({}); return; }

    var saved = $persistentStore.read(COOKIE_KEY) || "";
    if (pick(saved, "pt_key") === ptKey && pick(saved, "pt_pin") === ptPin) {
      console.log("[JD] Cookie 未变化，静默跳过");
      $done({}); return;
    }
    var isFirst = !saved;
    var ok = $persistentStore.write("pt_key=" + ptKey + "; pt_pin=" + ptPin + ";", COOKIE_KEY);
    if (ok) {
      var pinName = ptPin;
      try { pinName = decodeURIComponent(ptPin); } catch (e) {}
      notify(isFirst ? "Cookie 已保存" : "Cookie 已更新",
             "账号 " + pinName + "，可以关掉抓取开关了（留着也会自动续抓）");
      console.log("[JD] Cookie " + (isFirst ? "已保存" : "已更新") + "：" + pinName);
    } else {
      notify("Cookie 保存失败", "请检查存储后重试");
    }
    $done({}); return;
  }

  /* ================= 签到模式 ================= */
  function uuid16() {
    var s = "";
    var hex = "0123456789abcdef";
    for (var i = 0; i < 16; i++) s += hex[Math.floor(Math.random() * 16)];
    return s;
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      if (typeof setTimeout === "function") setTimeout(resolve, ms);
      else resolve();
    });
  }

  function api(cookie, functionId, bodyObj) {
    return new Promise(function (resolve) {
      var ts = String(Date.now());
      var url = "https://api.m.jd.com/client.action?functionId=" + functionId +
        "&appid=ld&client=android&clientVersion=11.0.0&networkType=wifi" +
        "&osVersion=31&uuid=" + uuid16() + "&timestamp=" + ts;
      var opts = {
        url: url,
        headers: {
          "User-Agent": UA,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "Accept": "*/*",
          "Cookie": cookie,
          "Referer": "https://h5.m.jd.com/",
          "Origin": "https://h5.m.jd.com"
        },
        body: "body=" + encodeURIComponent(JSON.stringify(bodyObj)) + "&build=167728"
      };
      $httpClient.post(opts, function (err, resp, data) {
        if (err) { resolve({ error: String(err) }); return; }
        var text = data == null ? "" : String(data);
        try { resolve(JSON.parse(text)); return; } catch (e) {}
        // 个别情况下返回 jsonp 包裹，剥掉外壳再试一次
        var m = text.match(/^[^(]*\(([\s\S]*)\)\s*;?\s*$/);
        if (m) { try { resolve(JSON.parse(m[1])); return; } catch (e2) {} }
        resolve({ error: "响应无法解析", raw: text.slice(0, 200) });
      });
    });
  }

  function isOk(res) {
    return res && (res.code === "0" || res.code === 0 || res.success === true);
  }
  function errText(res) {
    if (!res) return "";
    return String(res.errorMessage || res.message || res.echo || "");
  }
  function isNotLogin(res) {
    var t = errText(res) + " " + String((res && res.errorCode) || "");
    return /未登录|登录失效|登陆失效|not\s*login|nologin/i.test(t) ||
           String(res && res.code) === "1001";
  }
  function isThrottled(res) {
    var ec = String((res && res.errorCode) || "");
    var t = errText(res);
    return ec === "VH304" || ec === "TI120" || t.indexOf("火爆") >= 0 || t.indexOf("人数较多") >= 0;
  }
  // 在响应里多路找京豆余额数字，找不到就返回 null（不猜、不编）
  function findBeanNum(obj, depth) {
    if (!obj || typeof obj !== "object" || depth > 4) return null;
    var keys = ["beanNum", "jdBeanNum", "beanCount", "totalBeanNum", "jingBeanNum"];
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (typeof v === "number" && isFinite(v)) return v;
      if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
    }
    for (var k in obj) {
      var r = findBeanNum(obj[k], depth + 1);
      if (r != null) return r;
    }
    return null;
  }

  function doSign(cookie) {
    var body = { flag: "cp_sign", version: 2, channel: "签到领京豆" };
    return api(cookie, "signBeanIndex", body).then(function () {
      return api(cookie, "signBeanAct", body);
    }).then(function (act) {
      if (act && act.error) return { ok: false, text: "签到请求失败：" + act.error };
      if (isNotLogin(act)) return { ok: false, expired: true, text: "Cookie 已失效，请打开京东 App 重新触发抓取" };
      if (isOk(act)) {
        var d = (act && act.data) || {};
        var inner = (d && d.data) || d;
        var num = inner && (inner.beanNum != null ? inner.beanNum : null);
        if (num != null && Number(num) > 0) return { ok: true, text: "签到成功，+" + num + " 京豆" };
        var msg = errText(act) || (inner && inner.message) || "";
        if (/已签到|已经签到|重复签到/.test(msg)) return { ok: true, text: "今日已签到" };
        // code=0 却带着业务提示（如「当前签到人数较多，请稍晚再来」）不是真成功：
        // 这是京东的软拒绝——常见于今天已在 App 里签过，或被软限流。
        // 绝不把原话拼在「签到成功」后面误导人。
        if (/人数较多|火爆|稍晚再来|太火爆/.test(msg)) {
          return { ok: false, text: "没签上：京东返回「" + msg + "」（多半是今天已在 App 签过，或被软限流），等定时签到明天再试" };
        }
        if (msg) return { ok: false, text: "接口返回：" + msg };
        return { ok: true, text: "签到成功" };
      }
      var t = errText(act);
      if (/已签到|已经签到|重复签到/.test(t)) return { ok: true, text: "今日已签到" };
      if (isThrottled(act)) return { ok: false, text: "被风控限流（" + t + "），明天再试即可" };
      return { ok: false, text: "签到失败：" + (t || JSON.stringify(act).slice(0, 200)) };
    });
  }

  function doBeanTasks(cookie) {
    var done = 0, throttled = false, logs = [];
    function stepHome() {
      return api(cookie, "beanHomeIconDoTask", { flag: "0", viewChannel: "myjd" })
        .then(function () { return sleep(2000 + Math.random() * 2000); })
        .then(function () { return api(cookie, "beanHomeIconDoTask", { flag: "1", viewChannel: "AppHome" }); })
        .then(function (r2) {
          if (isThrottled(r2)) { throttled = true; logs.push("逛首页:限流"); }
          else if (isOk(r2) && !r2.errorCode) { done++; logs.push("逛首页:OK"); }
        });
    }
    function stepList() {
      return api(cookie, "beanTaskList", { viewChannel: "AppHome", beanVersion: 1 })
        .then(function (res) {
          if (!res || res.error) { logs.push("任务列表失败"); return null; }
          var tasks = ((res.data || {}).taskInfos) || [];
          var chain = Promise.resolve();
          var count = 0;
          tasks.forEach(function (t) {
            if (count >= 5 || throttled) return;
            if ((t.times || 0) >= (t.maxTimes || 1)) return;
            var subs = t.subTaskVOS || [];
            for (var i = 0; i < subs.length; i++) {
              if (subs[i].status !== 1 || !subs[i].taskToken) continue;
              (function (sub, task) {
                count++;
                chain = chain.then(function () {
                  return api(cookie, "beanDoTask", { actionType: 1, taskToken: sub.taskToken })
                    .then(function (r1) {
                      if (isThrottled(r1)) { throttled = true; return null; }
                      if (task.taskType === 8 || task.taskType === 9) {
                        var wait = Math.min(task.waitDuration || 5, 12) * 1000;
                        return sleep(wait).then(function () {
                          return api(cookie, "beanDoTask", { actionType: 0, taskToken: sub.taskToken });
                        }).then(function (r0) {
                          if (isThrottled(r0)) throttled = true;
                          else if (isOk(r0) && !r0.errorCode) { done++; logs.push(task.taskName + ":OK"); }
                        });
                      }
                      if (isOk(r1) && !r1.errorCode) { done++; logs.push(task.taskName + ":OK"); }
                      return null;
                    })
                    .then(function () { return sleep(2000 + Math.random() * 3000); });
                });
              })(subs[i], t);
              break; // 每个任务当天做一次即可
            }
          });
          return chain;
        });
    }
    return stepHome().then(stepList).then(function () {
      return "赚京豆完成 " + done + " 个" + (logs.length ? "（" + logs.join("、") + "）" : "") +
             (throttled ? "，中途被限流" : "");
    });
  }

  (function main() {
    var cookie = $persistentStore.read(COOKIE_KEY) || "";
    if (!cookie || !pick(cookie, "pt_key")) {
      notify("还没有 Cookie", "先开抓取开关，打开京东 App 点一次签到/领京豆页再回来");
      console.log("[JD] 未找到已存 Cookie，退出");
      $done(); return;
    }
    var pinName = pick(cookie, "pt_pin");
    try { pinName = decodeURIComponent(pinName); } catch (e) {}

    doSign(cookie).then(function (signRes) {
      var lines = [signRes.text];
      if (signRes.expired) { notify("Cookie 失效", signRes.text); $done(); return null; }
      if (!doTasks || !signRes.ok) {
        return api(cookie, "signBeanIndex", { flag: "cp_sign", version: 2, channel: "签到领京豆" })
          .then(function (idx) {
            var bal = findBeanNum(idx, 0);
            if (bal != null) lines.push("京豆余额：" + bal);
            notify(pinName, lines.join("\n"));
            console.log("[JD] " + pinName + " " + lines.join(" | "));
            $done(); return null;
          });
      }
      return doBeanTasks(cookie).then(function (taskText) {
        lines.push(taskText);
        notify(pinName, lines.join("\n"));
        console.log("[JD] " + pinName + " " + lines.join(" | "));
        $done(); return null;
      });
    }).catch(function (e) {
      notify("脚本异常", String(e));
      console.log("[JD] 异常：" + e);
      $done();
    });
  })();
})();

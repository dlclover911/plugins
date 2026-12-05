/**
 * baba-farm-probe.js
 * 芭芭农场接口探针 v1（临时诊断脚本，用完删除）
 *
 * 背景：芭芭农场没有公开的接口文档，本脚本的唯一任务是“发现”——
 * 在淘宝 App 里打开农场、点一次施肥时，看看实际发出的 mtop 请求里
 * 哪些接口名 / 参数跟农场有关，以及它们带不带签名、带不带登录态。
 *
 * 隐私约定（硬性）：
 * - 只报告接口名、命中的关键词、以及 sign / 登录 Cookie 的“有无”；
 * - 绝不读取、保存或上报任何 Cookie 值、sign 值、token 值；
 * - 不修改、不拦截任何请求，全部原样放行。
 *
 * 命中规则：请求的 URL + 请求体（URL 解码后）里出现农场相关关键词，
 * 且同一接口只通知一次（去重记录存 baba_probe_v1_seen）。
 * 没命中就完全沉默，不打扰正常使用。
 */
(function () {
  var STORE_KEY = "baba_probe_v1_seen";

  var WORDS = [
    "baba", "farm", "orchard", "fertil", "manure",
    "seed", "plant", "fruit", "crop", "harvest",
    "nongchang", "feiliao", "shifei", "jiaoshui",
    "yangfen", "guoshu", "zhongzhi"
  ];

  function finish() { $done({}); }

  if (typeof $request === "undefined" || !$request || !$request.url) {
    finish();
    return;
  }

  // ---- 收集可扫描文本：URL 全文 + 请求体（尽力转成字符串并解码） ----
  var rawBody = "";
  if (typeof $request.body === "string") {
    rawBody = $request.body;
  } else if ($request.body) {
    try { rawBody = JSON.stringify($request.body); } catch (e) { rawBody = ""; }
  }
  var decodedBody = rawBody;
  try { decodedBody = decodeURIComponent(rawBody); } catch (e) { /* 保持原文 */ }
  var haystack = ($request.url + "\n" + decodedBody).toLowerCase();

  // ---- 关键词命中检查 ----
  var hitWord = null;
  for (var i = 0; i < WORDS.length; i++) {
    if (haystack.indexOf(WORDS[i]) !== -1) { hitWord = WORDS[i]; break; }
  }
  if (!hitWord) { finish(); return; }

  // ---- 提取 mtop 接口名：优先 URL 路径，其次请求体里的 api 字段 ----
  var apiName = "";
  var fromUrl = $request.url.match(/mtop\.[a-z0-9._-]+/i);
  if (fromUrl) {
    apiName = fromUrl[0];
  } else {
    var fromBody = decodedBody.match(/mtop\.[a-z0-9._-]+/i);
    if (fromBody) apiName = fromBody[0];
  }
  if (!apiName) {
    var hostMatch = $request.url.match(/^https?:\/\/([^\/]+)(\/[^\?]*)?/);
    apiName = hostMatch ? (hostMatch[1] + (hostMatch[2] || "")) : $request.url;
  }

  // ---- 只判断“有无”，不取任何值 ----
  var hasSign = /(^|[?&\s"'%5c])sign\s*[=:]|x-sign/i.test($request.url + "\n" + rawBody);
  var cookieText = "";
  var hdrs = $request.headers || {};
  for (var k in hdrs) {
    if (String(k).toLowerCase() === "cookie") { cookieText = String(hdrs[k]); break; }
  }
  var hasLogin = /(^|;\s*)(unb|cookie2|_tb_token_|sgcookie)=/.test(cookieText);

  // ---- 去重：同一接口只报一次 ----
  var seenList = [];
  try {
    var stored = $persistentStore.read(STORE_KEY);
    if (stored) seenList = JSON.parse(stored);
    if (!Array.isArray(seenList)) seenList = [];
  } catch (e) { seenList = []; }
  if (seenList.indexOf(apiName) !== -1) { finish(); return; }
  seenList.push(apiName);
  try { $persistentStore.write(JSON.stringify(seenList), STORE_KEY); } catch (e) {}

  var detail =
    "接口: " + apiName +
    "\n关键词: " + hitWord +
    "\nsign: " + (hasSign ? "有" : "未见") +
    " | 登录Cookie: " + (hasLogin ? "有" : "未见") +
    "\n把这条截图发给开发者";

  console.log("[BabaProbe] " + apiName + " word=" + hitWord +
    " sign=" + hasSign + " login=" + hasLogin);
  $notification.post("芭芭农场探针: 命中一条", "", detail);
  finish();
})();

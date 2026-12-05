/**
 * baba-farm-probe-v2.js
 * 芭芭农场探针 v2（Egern 原生 ctx 脚本，临时诊断用，用完删模块）
 *
 * v1 的教训：关键词过滤太窄，一条没命中时分不清是“没抓到流量”
 * 还是“抓到了但词不对”。v2 改成宽网发现：
 * - 凡是模块匹配到的淘宝/天猫请求，一律登记其 mtop 接口名；
 * - 只报“接口名 + 关键词命中 + sign 有无 + 登录态有无”，
 *   绝不读取或保存任何 Cookie / sign / token 的值；
 * - 同一接口只通知一次，总量封顶 40 条，防刷屏；
 * - 被当作 generic 脚本手动运行时 = 自检：发一条通知，
 *   证明“模块已加载、脚本能跑”，与抓没抓到流量无关。
 */

const SEEN_KEY = "baba_probe_v2_seen";
const MAX_REPORTS = 40;

const FARM_WORDS = [
  "baba", "farm", "orchard", "fertil", "manure", "seed",
  "plant", "fruit", "crop", "harvest", "sunshine",
  "nongchang", "feiliao", "shifei", "jiaoshui",
  "yangfen", "guoshu", "zhongzhi"
];

function loadSeen(ctx) {
  try {
    const raw = ctx.storage.get(SEEN_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function findApiName(url, bodyText) {
  const m = (url + "\n" + bodyText).match(/mtop\.[a-z0-9._-]+/i);
  if (m) return m[0];
  const h = url.match(/^https?:\/\/([^\/]+)(\/[^\?]*)?/);
  return h ? h[1] + (h[2] || "") : url;
}

export default async function (ctx) {
  // ---------- generic 手动运行：自检 ----------
  if (!ctx.request) {
    const seen = loadSeen(ctx);
    ctx.notify({
      title: "芭芭农场探针 v2: 自检 OK",
      body: "模块已加载、脚本能跑。已记录接口 " + seen.length + " 条。" +
        (seen.length ? "\n最近一条: " + seen[seen.length - 1] : "\n还没有抓到任何淘宝请求，去农场施肥一次再看。")
    });
    return {
      type: "widget",
      children: [
        { type: "text", text: "芭芭探针 v2 自检 OK", font: { size: "headline", weight: "semibold" } },
        { type: "text", text: "已记录接口 " + seen.length + " 条", font: { size: "body" } }
      ],
      padding: 16
    };
  }

  // ---------- http_request：登记接口 ----------
  const url = ctx.request.url || "";
  let bodyText = "";
  let bodyRead = false;
  try {
    bodyText = await ctx.request.text();
    bodyRead = true;
  } catch (e) {
    bodyText = "";
  }

  const scanText = (url + "\n" + bodyText).toLowerCase();
  let hit = "";
  for (const w of FARM_WORDS) {
    if (scanText.indexOf(w) !== -1) { hit = w; break; }
  }

  const apiName = findApiName(url, bodyText);
  const hasSign = /(^|[?&\s"'])sign\s*[=:]|x-sign/i.test(url + "\n" + bodyText);

  let hasLogin = false;
  try {
    const cookie = ctx.request.headers.get("cookie") || "";
    hasLogin = /(^|;\s*)(unb|cookie2|_tb_token_|sgcookie)=/.test(cookie);
  } catch (e) { /* 取不到头就记未见 */ }

  const seen = loadSeen(ctx);
  if (seen.indexOf(apiName) === -1 && seen.length < MAX_REPORTS) {
    seen.push(apiName);
    try { ctx.storage.set(SEEN_KEY, JSON.stringify(seen)); } catch (e) {}
    ctx.notify({
      title: "芭芭探针 v2: 新接口" + (hit ? "（疑似农场 ★）" : ""),
      body: "接口: " + apiName +
        "\n关键词: " + (hit || "无") +
        "\nsign: " + (hasSign ? "有" : "未见") +
        " | 登录Cookie: " + (hasLogin ? "有" : "未见") +
        "\n截图发开发者（第 " + seen.length + "/" + MAX_REPORTS + " 条）"
    });
  }

  // body 读过就必须原样还回去，保证请求不被探针改动
  if (bodyRead) return { body: bodyText };
}

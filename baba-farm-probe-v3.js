/**
 * baba-farm-probe-v3.js
 * 芭芭农场探针 v3（Egern 原生 ctx 脚本，最后一版探针，用完删模块）
 *
 * v2 的教训（2026-12-06 实机）：通知靠“存储去重清单”出数，并发请求
 * 读-改-写同一清单会互相覆盖，计数还会无故重置 — 通知流不是完整清单。
 * v3 因此彻底不用存储：
 * - 只报两类请求：① 淘宝/天猫 mtop 网关（acs/h5api/trade-acs/guide-acs）
 *   的每一个请求；② 其他淘宝/天猫请求中真正命中农场关键词的；
 * - 关键词 baba 改为边界匹配，剔除 alibaba 造成的误报；
 * - 每条通知带：方法、接口名、业务提示字段（scene/bizCode 等标识类
 *   字段名+值，这类值是场景标识不是凭据）、sign 有无、登录态有无；
 * - 绝不报告 Cookie / sign / token 的值；请求体读完原样放行。
 *
 * 用法决定成败：启用模块后立刻进农场，只做施肥+集肥料页，做完立刻
 * 停用模块。这一小段里弹出的网关请求就是完整样本，不掺日常流量。
 */

const GATEWAY_RE = /^(acs|h5api|trade-acs|guide-acs)\./i;

// 边界匹配：baba 不能是 alibaba 的一部分
function hasBaba(text) {
  const cleaned = text.replace(/alibaba/g, " ");
  return /(^|[^a-z])baba([^a-z]|$)/.test(cleaned);
}

const PLAIN_WORDS = [
  "farm", "orchard", "fertil", "manure", "seedling",
  "plant", "fruit", "crop", "harvest", "sunshine",
  "nongchang", "feiliao", "shifei", "jiaoshui",
  "yangfen", "guoshu", "zhongzhi"
];

function hitWord(text) {
  if (hasBaba(text)) return "baba";
  for (const w of PLAIN_WORDS) {
    if (text.indexOf(w) !== -1) return w;
  }
  return "";
}

function apiNameOf(url, bodyText) {
  const m = (url + "\n" + bodyText).match(/mtop\.[a-z0-9._-]+/i);
  if (m) return m[0];
  const h = url.match(/^https?:\/\/([^\/]+)(\/[^\?]*)?/);
  return h ? h[1] + (h[2] || "") : url;
}

// 只提取标识类字段（场景/业务码），不碰任何凭据类字段
function bizHints(bodyText) {
  const hints = [];
  const re = /["']?(scene|bizCode|bizType|appName|moduleName|feature|source)["']?\s*[:=]\s*["']([\w.-]{2,40})["']/g;
  let m;
  while ((m = re.exec(bodyText)) !== null && hints.length < 2) {
    hints.push(m[1] + "=" + m[2]);
  }
  return hints.join(", ");
}

export default async function (ctx) {
  // ---------- generic 手动运行：自检 ----------
  if (!ctx.request) {
    ctx.notify({
      title: "芭芭农场探针 v3: 自检 OK",
      body: "脚本能跑。现在立刻进淘宝芭芭农场施肥一次、打开集肥料页，做完回来停用模块，把新弹的通知发开发者。"
    });
    return {
      type: "widget",
      children: [
        { type: "text", text: "芭芭探针 v3 自检 OK", font: { size: "headline", weight: "semibold" } },
        { type: "text", text: "进农场施肥一次就是完整样本", font: { size: "body" } }
      ],
      padding: 16
    };
  }

  // ---------- http_request ----------
  const url = ctx.request.url || "";
  const hostMatch = url.match(/^https?:\/\/([^\/]+)/);
  const host = hostMatch ? hostMatch[1] : "";
  const isGateway = GATEWAY_RE.test(host);

  let bodyText = "";
  let bodyRead = false;
  try {
    bodyText = await ctx.request.text();
    bodyRead = true;
  } catch (e) { bodyText = ""; }

  let decoded = bodyText;
  try { decoded = decodeURIComponent(bodyText); } catch (e) { /* 保持原文 */ }
  const scanText = (url + "\n" + decoded).toLowerCase();
  const word = hitWord(scanText);

  if (isGateway || word) {
    const hasSign = /(^|[?&\s"'])sign\s*[=:]|x-sign/i.test(url + "\n" + bodyText);
    let hasLogin = false;
    try {
      const cookie = ctx.request.headers.get("cookie") || "";
      hasLogin = /(^|;\s*)(unb|cookie2|_tb_token_|sgcookie)=/.test(cookie);
    } catch (e) { /* 记未见 */ }

    const hints = bizHints(decoded);
    ctx.notify({
      title: "芭芭探针 v3" + (word ? "（疑似农场 ★）" : "（网关）"),
      body: (ctx.request.method || "GET") + " " + apiNameOf(url, decoded) +
        (word ? "\n关键词: " + word : "") +
        (hints ? "\n业务提示: " + hints : "") +
        "\nsign: " + (hasSign ? "有" : "未见") +
        " | 登录Cookie: " + (hasLogin ? "有" : "未见")
    });
  }

  if (bodyRead) return { body: bodyText };
}

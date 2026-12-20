// Jump2Rex: TMDB / IMDb / 豆瓣详情页弹窗，点击跳 Rex 打开
// 深链格式 2026-12-21 实测：rex://tmdb?id=<id>&type=movie|tv 可用；
// rex://search、rex://detail 不可用。豆瓣页无 TMDB ID，改从页面提取 IMDb 编号走 rex://imdb。
const url = ($request && $request.url) || ($response && $response.url) || "";
let urlScheme = "";
let subtitle = "";

if (url.includes("themoviedb.org")) {
  const m = url.match(/\/(movie|tv)\/(\d+)/);
  if (m) {
    urlScheme = "rex://tmdb?id=" + m[2] + "&type=" + m[1];
    subtitle = "TMDB " + (m[1] === "movie" ? "电影" : "剧集");
  }
} else if (url.includes("imdb.com")) {
  const m = url.match(/\/title\/(tt\d+)/);
  if (m) {
    urlScheme = "rex://imdb?id=" + m[1];
    subtitle = "IMDb: " + m[1];
  }
} else if (url.includes("douban.com")) {
  // 豆瓣走 http-response，从页面里提取 IMDb 编号
  const body = ($response && $response.body) || "";
  const m = body.match(/tt\d{7,}/);
  if (m) {
    urlScheme = "rex://imdb?id=" + m[0];
    subtitle = "豆瓣影片 · IMDb: " + m[0];
  }
}

if (urlScheme) {
  $notification.post("Rex", subtitle, "点击在 Rex 中打开", { openUrl: urlScheme });
}
$done({});

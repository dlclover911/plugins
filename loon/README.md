# Loon 自用插件目录

dlclover 的 QX 定制脚本迁移到 Loon 的版本，全部收在这里。脚本与 QX 版同源：
universal 脚本本身三平台兼容，这里是 Loon 专用副本，插件指向本目录，
更新时注意同步根目录 QX 版（或反之）。

## 插件（Loon 里从 URL 添加）

- iKuuu 每日签到：https://raw.githubusercontent.com/dlclover911/plugins/main/loon/ikuuu-checkin.plugin
- 星驰 API 每日签到：https://raw.githubusercontent.com/dlclover911/plugins/main/loon/xingchi-checkin.plugin
- AgentRouter 登录签到：https://raw.githubusercontent.com/dlclover911/plugins/main/loon/agentrouter-checkin.plugin
- B站每日等级任务（投币强制关闭）：https://raw.githubusercontent.com/dlclover911/plugins/main/loon/bilibili-daily.plugin
- Telegram 链接跳 Regram：https://raw.githubusercontent.com/dlclover911/plugins/main/loon/telegram-regram.plugin

## 迁移后需要手动做的（存储不互通，QX 的抓包带不过来）

1. iKuuu：Loon 开着时用 Safari 打开 ikuuu.top（已登录状态）抓一次 Cookie；
   Cookie 约 7 天硬过期，过期后重新登录再抓。当前票据 2026-12-20 13:00 到期。
2. 星驰：打开 xingchiapi.com 控制台抓一次登录凭据；自动续期需另行绑定
   独立会话（插件里打开「自动续期」后手动运行「绑定独立续期会话」）。
3. AgentRouter：插件设置里填本站账号/密码，或 Safari 无痕打开
   https://agentrouter.org/loon-setup?account=邮箱&sitePassword=密码 保存一次。
4. B站：打开 B站 App 抓一次 Cookie。投币已强制关闭。
5. 京东京豆签到已放弃（2026-12-07），不迁移；京东比价用 kelee 的 JD_Price 插件。
6. PingMe 用现有 axhani PingMe 插件，不在本目录重复造。

## 注意

- 插件参数里填的密码只存本机，不要分享填好的配置/备份。
- 同一签到不要在 QX 和 Loon 同时开定时，避免重复签到/互相踢会话；
  切 Loon 为主力后关掉 QX 对应任务。

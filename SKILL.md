---
name: wechat-ilink-bridge
description: 把个人 AI 助理接入个人微信（腾讯官方 iLink Bot / ClawBot 接口）：扫码绑定、长轮询收发文字/图片/视频/文件/语音、typing 即时反馈、温存窗口免冷启动、看门狗保活自愈。适用于用户想在微信里和助理聊天、上传饮食照片等场景。
---

# 微信 iLink 桥接

## 原理

2026 年微信上线官方 Bot 接口 iLink（ClawBot，`ilinkai.weixin.qq.com`），个人微信可合法接机器人：扫码绑定后机器人以独立身份出现在微信里，像好友一样聊天。长轮询主动外连，不需要公网 IP / 回调域名。主动推送限用户最近发消息后 24 小时内。

## 部署

1. 克隆开源 SDK（MIT，零依赖）并审查：只应连 `ilinkai.weixin.qq.com` 与 `novac2c.cdn.weixin.qq.com`。
   `git clone --depth 1 https://github.com/abczsl520/weixin-bot-sdk.git sdk`
2. **修 SDK 的 aes_key 编码 bug**（不修图片/视频/文件显示「已过期或被清理」）：`sdk/src/bot.js` 中四处 `Buffer.from(uploaded.aeskey, 'hex').toString('base64')` 改为 `Buffer.from(uploaded.aeskey).toString('base64')`（base64 的是 hex 字符串本身，对照腾讯官方 openclaw-weixin 源码）。
3. 运行 `scripts/bridge.mjs`（放在含 `sdk/` 的目录）：首次生成二维码链接 `qr-url.txt`，转成二维码图片发用户扫码（微信 8.0.70+）。凭据存 `.credentials.json`（0600，勿入库/外泄）。
4. 消息落 `inbox.jsonl`（含 from/contextToken/type/text，媒体下载到 `media/`，语音带微信转文字）；回复把 `{"to","contextToken","text"}` 或 `imageFile`/`videoFile`/`filePath`+`caption` 写成 JSON 放 `outbox/`，桥接 0.5 秒内发出。

## 速度与可靠性（实测踩坑）

- **冷启动是延迟主因**：每条消息新启动 agent 要几十秒~1 分钟。解法是温存窗口：处理会话回复后不退出，每 5 秒查 inbox 新行并更新心跳文件 `warm-heartbeat.txt`，最长等 6 小时，追问同会话直接处理；检测 hook 见心跳新鲜（<30 秒）不重复唤醒。
- **防重复回复**：检测脚本单实例锁（flock）；处理前先把 messageId 写入 `processed.txt` 占位；桥接 outbox 发送前先 rename 占位（`.sending`）且 3 分钟内相同回复去重。注意 outbox 扫描间隔太短会与发送并发，必须用占位+busy 锁。
- **typing 即时反馈**：收到消息同一秒发 sendTyping，之后每 15 秒续期，回复发出即停。typing 只是回执，不代表生成完成。
- **连发合并**：多条未处理消息合并成一轮只回一条。
- **会话过期**（errcode -14）：删 `.credentials.json` 重启桥接，生成新二维码请用户重扫。不要反复换绑，会加重下行路由残留。
- **看门狗**：`scripts/watchdog.sh` 每 10 分钟由 cron 调用，进程死了自动拉起（兼保活防主机休眠），会话过期写 `NEED-RESCAN.txt` 标记并通知用户扫码。

## 归档

每轮微信对话归档到专属旁聊；有长期价值的事实同步长期记忆。归档在回复发出之后做，不阻塞回复。

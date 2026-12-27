# wechat-ilink-bridge

把个人 AI 助理接入个人微信的 Muse Skill，基于腾讯官方 iLink Bot（ClawBot）接口。

扫码绑定后，助理以独立机器人身份出现在微信里，像好友一样聊天：收发文字、图片、视频、文件、语音（带转文字），长轮询主动外连，不需要公网 IP。

## 特点

- 官方接口，非逆向、非挂个人号
- typing 即时反馈 + 6 小时温存窗口，追问免冷启动
- 三层防重复回复（单实例锁、占位标记、发送去重）
- 看门狗保活自愈，会话过期自动提示重扫
- 修复开源 SDK 的 aes_key 编码 bug（图片/视频/文件「已过期」问题）

## 用法

见 [SKILL.md](SKILL.md)。桥接脚本在 `scripts/bridge.mjs`，看门狗在 `scripts/watchdog.sh`。

依赖开源 SDK [weixin-bot-sdk](https://github.com/abczsl520/weixin-bot-sdk)（MIT），部署时克隆到同目录 `sdk/`。

## License

MIT

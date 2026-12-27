#!/usr/bin/env bash
# 微信桥接看门狗：进程死了自动拉起；会话过期写标记等待重新扫码
DIR="$HOME/workspace/wechat-bridge"
cd "$DIR" || exit 1
if pgrep -f "node bridge.mjs" > /dev/null; then
  echo "$(date '+%F %T') ok bridge running"
  exit 0
fi
echo "$(date '+%F %T') bridge dead, restarting"
if tail -5 bridge.log | grep -q "session expired"; then
  echo "session expired, need rescan" > NEED-RESCAN.txt
  echo "$(date '+%F %T') session expired marker written"
fi
rm -f NEED-RESCAN.txt.tmp
nohup node bridge.mjs >> bridge.log 2>&1 &
sleep 3
if pgrep -f "node bridge.mjs" > /dev/null; then
  echo "$(date '+%F %T') restarted ok pid $(pgrep -f 'node bridge.mjs' | head -1)"
else
  echo "$(date '+%F %T') restart FAILED"
  exit 1
fi

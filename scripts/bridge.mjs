import fs from 'node:fs';
import path from 'node:path';
import { WeixinBot } from './sdk/src/bot.js';

const dir = path.dirname(new URL(import.meta.url).pathname);
const inbox = path.join(dir, 'inbox.jsonl');
const outboxDir = path.join(dir, 'outbox');
const mediaDir = path.join(dir, 'media');
fs.mkdirSync(outboxDir, { recursive: true });
fs.mkdirSync(mediaDir, { recursive: true });

const bot = new WeixinBot({ credentialsPath: path.join(dir, '.credentials.json') });
const typingTimers = [];

bot.on('message', async (msg) => {
  bot.sendTyping(msg.from, msg.contextToken).catch(() => {});
  let typingCount = 0;
  const typingTimer = setInterval(() => {
    if (++typingCount > 8) { clearInterval(typingTimer); return; }
    bot.sendTyping(msg.from, msg.contextToken).catch(() => {});
  }, 15000);
  typingTimers.push(typingTimer);
  const rec = { messageId: msg.messageId, from: msg.from, timestamp: msg.timestamp, type: msg.type, text: msg.text || '', contextToken: msg.contextToken };
  try {
    if (msg.type === 'image' && msg.image) {
      const buf = await bot.downloadImage(msg.image);
      const file = path.join(mediaDir, `${msg.messageId}.jpg`);
      fs.writeFileSync(file, buf);
      rec.mediaFile = file;
    } else if (msg.type === 'file' && msg.file) {
      const buf = await bot.downloadFile(msg.file);
      const file = path.join(mediaDir, `${msg.messageId}-${msg.file.file_name || 'file'}`);
      fs.writeFileSync(file, buf);
      rec.mediaFile = file;
    } else if (msg.type === 'voice' && msg.voice) {
      const buf = await bot.downloadVoice(msg.voice);
      const file = path.join(mediaDir, `${msg.messageId}.silk`);
      fs.writeFileSync(file, buf);
      rec.mediaFile = file;
    }
  } catch (e) { rec.mediaError = String(e.message || e); }
  fs.appendFileSync(inbox, JSON.stringify(rec) + '\n');
  console.log('msg', rec.type, rec.text.slice(0, 50));
});

bot.on('error', (e) => console.error('error', e.message || e));
bot.on('session:expired', (c) => { console.error('session expired', c); process.exit(2); });

// Outbox watcher: reply files {to, contextToken, text} or {to, contextToken, imageFile, caption}
const sentHashes = new Map();
let outboxBusy = false;
setInterval(async () => {
  if (outboxBusy) return;
  outboxBusy = true;
  try {
  for (const name of fs.readdirSync(outboxDir).filter(n => n.endsWith('.json'))) {
    const file = path.join(outboxDir, name);
    const claimed = file + '.sending';
    try { fs.renameSync(file, claimed); } catch { continue; }
    try {
      const job = JSON.parse(fs.readFileSync(claimed, 'utf-8'));
      const hash = job.to + '|' + (job.contextToken || '') + '|' + (job.text || job.caption || '') + '|' + (job.imageFile || job.filePath || '');
      const now = Date.now();
      if (sentHashes.has(hash) && now - sentHashes.get(hash) < 180000) {
        fs.renameSync(claimed, file + '.dup');
        console.log('dup skipped', name);
        continue;
      }
      sentHashes.set(hash, now);
      if (job.imageFile) await bot.sendImage(job.to, fs.readFileSync(job.imageFile), job.contextToken, job.caption || '');
      else if (job.videoFile) await bot.sendVideo(job.to, fs.readFileSync(job.videoFile), job.contextToken, job.caption || '');
      else if (job.filePath) await bot.sendFile(job.to, fs.readFileSync(job.filePath), path.basename(job.filePath), job.contextToken, job.caption || '');
      else await bot.sendText(job.to, job.text, job.contextToken);
      fs.renameSync(claimed, file + '.sent');
      typingTimers.splice(0).forEach(t => clearInterval(t));
      console.log('sent', name);
    } catch (e) {
      console.error('outbox fail', name, e.message || e);
      try { fs.renameSync(claimed, file + '.failed'); } catch {}
    }
  }
  } finally { outboxBusy = false; }
}, 500);

if (!bot.isLoggedIn) {
  await bot.login({ onQrCode: (url) => { fs.writeFileSync(path.join(dir, 'qr-url.txt'), url); console.log('QR:', url); } });
  console.log('login ok');
}
bot.start();
console.log('bridge running');

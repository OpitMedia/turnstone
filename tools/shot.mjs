// Drives headless Chromium over the DevTools protocol: loads one page, waits for window.__shotReady,
// prints every console message and exception, and writes a PNG.
// usage: node shot.mjs <url> <out.png> [width] [height]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const url = process.argv[2];
const out = process.argv[3];
const width = Number(process.argv[4] ?? 1280);
const height = Number(process.argv[5] ?? 800);
const PORT = 9222 + Math.floor(Math.random() * 300);

const chrome = spawn('/usr/bin/chromium', [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu-sandbox',
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  '--hide-scrollbars',
  '--mute-audio',
  '--no-first-run',
  '--disable-extensions',
  `--remote-debugging-port=${PORT}`,
  `--window-size=${width},${height}`,
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let chromeErr = '';
chrome.stderr.on('data', (d) => {
  chromeErr += d.toString();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error('chromium did not come up\n' + chromeErr.slice(-2000));
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
const logs = [];

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ')}`);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`[exception] ${d.text} ${d.exception?.description ?? ''}`);
  }
  if (msg.method === 'Log.entryAdded') {
    logs.push(`[log:${msg.params.entry.level}] ${msg.params.entry.text}`);
  }
});

await new Promise((resolve) => ws.addEventListener('open', resolve));

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });

let ready = false;
for (let i = 0; i < 120; i += 1) {
  await sleep(250);
  try {
    const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    if (r.result?.value === true) {
      ready = true;
      break;
    }
  } catch {
    /* page may still be loading */
  }
}

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(shot.data, 'base64'));

const info = await send('Runtime.evaluate', {
  expression: `JSON.stringify((() => { const t = window.__turnstone; if (!t) return { ok: false };
    const s = t.run.state; return { ok: true, mode: s.mode, fuel: Math.round(s.fuel), cinders: s.cinders,
      score: s.score, mined: s.mined, turns: s.turns, ready: window.__shotReady === true,
      pos: t.run.player.pos.map(v => Math.round(v*10)/10), up: t.run.player.gUp }; })())`,
  returnByValue: true,
});

console.log('ready:', ready);
console.log('state:', info.result?.value);
console.log('logs:');
for (const line of logs) console.log('  ' + line);
console.log('png done');

ws.close();
chrome.kill('SIGKILL');
process.exit(0);

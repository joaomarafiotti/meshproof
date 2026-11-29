#!/usr/bin/env node
// Development helper: screenshots of the running app for visual review.
//
// Drives a headless Chrome with a temporary profile (never the user's own)
// through the DevTools protocol: open a URL, optionally run a script (click,
// scroll), save a screenshot and report page errors. No wallet extension is
// available in this mode, so sign-in and purchases cannot be exercised here.
//
//   node scripts/dev-screenshot.mjs <out.png> <width> <height> <url> [script] [waitMs]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, width, height, url, script = '', waitMs = '7000'] = process.argv.slice(2);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(process.env.CDP_PROFILE_DIR || tmpdir(), 'meshproof-chrome-'));

const chrome = spawn(
  CHROME,
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', `--window-size=${width},${height}`, 'about:blank'],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('Chrome did not start');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      // Browser-level errors: failed requests, blocked cross-origin calls.
      const entry = message.params.entry;
      errors.push(`[${entry.source}] ${entry.text}${entry.url ? ` (${entry.url})` : ''}`.slice(0, 300));
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const call = ++id;
      pending.set(call, resolve);
      ws.send(JSON.stringify({ id: call, method, params }));
    });

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(height), deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(Number(waitMs));
  if (script) {
    const result = await send('Runtime.evaluate', { expression: `(async () => { ${script} })()`, awaitPromise: true, returnByValue: true });
    if (result.result?.exceptionDetails) errors.push(`script: ${result.result.exceptionDetails.exception?.description}`);
    else if (result.result?.result?.value !== undefined) console.log('script result:', JSON.stringify(result.result.result.value));
    await sleep(1500);
  }
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(`${out.split('/').pop()} saved${errors.length ? ` | page errors: ${errors.length}` : ' | no page errors'}`);
  for (const e of errors.slice(0, 6)) console.log('  !', String(e).split('\n')[0]);
  ws.close();
} finally {
  chrome.kill('SIGTERM');
}

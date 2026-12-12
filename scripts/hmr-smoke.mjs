import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const base = 'https://localhost:3443';
const client = await (await fetch(`${base}/@vite/client`)).text();
const token = client.match(/const wsToken = "([^"]+)"/)?.[1];
assert.ok(token, 'Vite WebSocket token');
// Load CSS into Vite's module graph before editing it.
await fetch(`${base}/src/index.css`);
const ws = new WebSocket(`wss://localhost:3443/?token=${token}`, 'vite-hmr');
const file = new URL('../apps/web/src/index.css', import.meta.url);
const original = readFileSync(file, 'utf8');
let changed = false;
const timer = setTimeout(() => { if (changed) writeFileSync(file, original); console.error('HMR timeout'); process.exit(1); }, 20000);
try {
  await new Promise((resolve, reject) => {
    ws.onerror = reject;
    ws.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.type === 'connected') {
        changed = true;
        writeFileSync(file, `${original}\n/* Temporary HMR smoke check */\n`);
      }
      if (message.type === 'update' && message.updates.some(u => u.path === '/src/index.css')) resolve();
    };
  });
  console.log('Vite HMR over trusted WSS, triggered by a bind-mounted source edit: OK');
} finally { if (changed) writeFileSync(file, original); ws.close(); clearTimeout(timer); }

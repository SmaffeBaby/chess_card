import assert from 'node:assert/strict';
// Node does not use macOS Keychain; pass NODE_EXTRA_CA_CERTS with mkcert rootCA.pem.
const base = process.env.SMOKE_URL || 'https://localhost:3443';
assert.equal((await fetch(`${base}/api/health`)).status, 200);
assert.equal((await fetch(`${base}/api/me`)).status, 401);
assert.equal((await fetch(`${base}/api/does-not-exist`)).status, 404);
const doc = await (await fetch(`${base}/api/openapi.json`)).json();
assert.ok(doc.paths['/api/health']);
assert.ok((await (await fetch(base)).text()).includes('Chess Platform'));
const ws = new WebSocket(base.replace(/^http/, 'ws') + '/api/ws');
const queue = [];
let waiter;
ws.onmessage = ({ data }) => { const msg = JSON.parse(data); if (waiter) { const resolve = waiter; waiter = undefined; resolve(msg); } else queue.push(msg); };
const timer = setTimeout(() => { console.error('WebSocket smoke timeout'); process.exit(1); }, 15000);
const next = () => queue.length ? Promise.resolve(queue.shift()) : new Promise(resolve => { waiter = resolve; });
try {
  const initial = await next();
  assert.equal(initial.type, 'position');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e5' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e4' }));
  const position = await next();
  assert.equal(position.type, 'position');
  assert.match(position.fen, / b /);
  ws.send(JSON.stringify({ type: 'reset' }));
  assert.equal((await next()).fen, initial.fen);
  console.log(`${new URL(base).protocol === 'https:' ? 'HTTPS' : 'HTTP'}, API, OpenAPI, JWT rejection and WebSocket move validation: OK`);
} finally { ws.close(); clearTimeout(timer); }

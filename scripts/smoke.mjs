import assert from 'node:assert/strict';
// Node does not use macOS Keychain; pass NODE_EXTRA_CA_CERTS with mkcert rootCA.pem.
const base = process.env.SMOKE_URL || 'https://localhost:3443';
assert.equal((await fetch(`${base}/api/health`)).status, 200);
assert.equal((await fetch(`${base}/api/me`)).status, 401);
assert.equal((await fetch(`${base}/api/does-not-exist`)).status, 404);
const doc = await (await fetch(`${base}/api/openapi.json`)).json();
assert.ok(doc.paths['/api/health']);
assert.match(await (await fetch(base)).text(), /<title>Deckmate\b/);
const ws = new WebSocket(base.replace(/^http/, 'ws') + '/api/ws?mode=classic');
const queue = [];
let waiter;
ws.onmessage = ({ data }) => { const msg = JSON.parse(data); if (waiter) { const resolve = waiter; waiter = undefined; resolve(msg); } else queue.push(msg); };
const timer = setTimeout(() => { console.error('WebSocket smoke timeout'); process.exit(1); }, 15000);
const next = () => queue.length ? Promise.resolve(queue.shift()) : new Promise(resolve => { waiter = resolve; });
try {
  const initial = await next();
  assert.equal(initial.type, 'position');
  assert.equal(initial.mode, 'classic');
  assert.equal(initial.legal_moves.length, 20);
  assert.equal(initial.can_draw, false);
  ws.send(JSON.stringify({ type: 'draw_card' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e5' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e4' }));
  const position = await next();
  assert.equal(position.type, 'position');
  assert.match(position.fen, / b /);
  ws.send(JSON.stringify({ type: 'reset' }));
  const reset = await next();
  assert.equal(reset.fen, initial.fen);
  assert.equal(reset.mode, 'classic');
  assert.equal(reset.legal_moves.length, 20);
  assert(!reset.legal_moves.includes('e1g1'));
  assert(!reset.legal_moves.includes('e1c1'));
  for (const sequence of [
    { moves: ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f1e2', 'f8e7', 'e1g1', 'e8g8'], white: 'RNBQ1RK1', black: 'rnbq1rk1' },
    { moves: ['d2d4', 'd7d5', 'b1c3', 'b8c6', 'c1f4', 'c8f5', 'd1d2', 'd8d7', 'e1c1', 'e8c8'], white: '2KR1BNR', black: '2kr1bnr' },
  ]) {
    let current = reset;
    for (const uci of sequence.moves) {
      assert(current.legal_moves.includes(uci), `Expected legal move ${uci}`);
      ws.send(JSON.stringify({ type: 'move', uci }));
      current = await next();
      assert.equal(current.type, 'position');
    }
    const ranks = current.fen.split(' ')[0].split('/');
    assert.equal(ranks[0], sequence.black);
    assert.equal(ranks[7], sequence.white);
    assert.equal(current.fen.split(' ')[2], '-');
    assert.match(current.history.at(-1).label, /Рокировка/);
    ws.send(JSON.stringify({ type: 'reset' }));
    assert.equal((await next()).fen, initial.fen);
  }
  console.log(`${new URL(base).protocol === 'https:' ? 'HTTPS' : 'HTTP'}, API, OpenAPI, JWT rejection and WebSocket move validation: OK`);
} finally { ws.close(); clearTimeout(timer); }

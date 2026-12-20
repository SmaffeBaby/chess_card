import assert from 'node:assert/strict';
import { allOpeningsFromSquare, blackOpeningSuggestions, compatibleOpenings, indexCatalog, openingMatches, openingMoveFrom, openingPreview, openingSuggestions, positionKey, recognizedOpening, searchOpenings, selectedOpening } from '../apps/web/src/utils/openings.ts';
// Node does not use macOS Keychain; pass NODE_EXTRA_CA_CERTS with mkcert rootCA.pem.
const base = process.env.SMOKE_URL || 'https://localhost:3443';
assert.equal((await fetch(`${base}/api/health`)).status, 200);
assert.equal((await fetch(`${base}/api/me`)).status, 401);
assert.equal((await fetch(`${base}/api/does-not-exist`)).status, 404);
const doc = await (await fetch(`${base}/api/openapi.json`)).json();
assert.ok(doc.paths['/api/health']);
assert.match(await (await fetch(base)).text(), /<title>Deckmate\b/);
const catalogResponse = await fetch(`${base}/openings.json`);
assert.equal(catalogResponse.status, 200);
const openings = indexCatalog(await catalogResponse.json());
assert(openings.catalog.openings.length > 3000);
const najdorf = searchOpenings(openings.choices, 'сицилианская найдорф').find(line => line.name === 'Sicilian Defense: Najdorf Variation');
assert(najdorf);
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
  const whiteKnight = compatibleOpenings(openingMatches(openings, initial.fen), initial.legal_moves, 'g1');
  const startsWithKnight = whiteKnight.filter(match => match.line.uci[match.ply].startsWith('g1'));
  const laterKnight = whiteKnight.filter(match => !match.line.uci[match.ply].startsWith('g1'));
  assert(startsWithKnight.some(match => match.line.name === 'Zukertort Opening'));
  assert(laterKnight.some(match => match.line.name === 'Italian Game'));
  assert.deepEqual(whiteKnight, [...startsWithKnight, ...laterKnight]);
  assert(whiteKnight.every(match => openingMoveFrom(match.line, 'g1', match.ply) >= 0));
  assert(allOpeningsFromSquare(openings, 'g1', whiteKnight).every(match => openingMoveFrom(match.line, 'g1', match.ply) >= 0));
  ws.send(JSON.stringify({ type: 'draw_card' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e5' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e4' }));
  const position = await next();
  assert.equal(position.type, 'position');
  assert.match(position.fen, / b /);
  const blackDefenses = blackOpeningSuggestions(compatibleOpenings(openingMatches(openings, position.fen), position.legal_moves, null, true));
  assert.deepEqual(blackDefenses.map(match => match.line.uci[match.ply]), ['c7c5', 'e7e6', 'c7c6', 'd7d5', 'g8f6']);
  assert(blackDefenses.every(match => match.line.name.includes('Defense')));
  const blackKnight = compatibleOpenings(openingMatches(openings, position.fen), position.legal_moves, 'g8');
  assert(blackKnight.some(match => match.line.name === 'Alekhine Defense' && match.line.uci[match.ply] === 'g8f6'));
  assert(blackKnight.some(match => match.line.name === 'Italian Game: Two Knights Defense' && !match.line.uci[match.ply].startsWith('g8')));
  assert(blackKnight.every(match => openingMoveFrom(match.line, 'g8', match.ply) >= 0));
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
  let current = reset;
  for (const [ply, uci] of najdorf.uci.entries()) {
    const matches = openingMatches(openings, current.fen);
    const guidance = selectedOpening(najdorf, matches);
    const preview = openingPreview(openings.catalog, najdorf, ply);
    assert.equal(positionKey(preview.fen), positionKey(current.fen));
    assert.equal(preview.previousMove, ply ? najdorf.uci[ply - 1] : null);
    assert.equal(guidance.ply, ply);
    assert.equal(guidance.line.uci[ply], uci);
    assert(current.legal_moves.includes(uci));
    if (ply === 1) {
      const suggestions = openingSuggestions(compatibleOpenings(matches, current.legal_moves), recognizedOpening(matches));
      assert(suggestions.some(match => match.line.uci[match.ply] === 'c7c5'));
      assert(suggestions.some(match => match.line.uci[match.ply] === 'e7e6'));
    }
    ws.send(JSON.stringify({ type: 'move', uci }));
    current = await next();
    assert.equal(current.type, 'position');
  }
  assert.equal(selectedOpening(najdorf, openingMatches(openings, current.fen)).ply, najdorf.uci.length);
  assert.equal(positionKey(openingPreview(openings.catalog, najdorf, najdorf.uci.length).fen), positionKey(current.fen));
  assert.equal(recognizedOpening(openingMatches(openings, current.fen)).name, najdorf.name);
  ws.send(JSON.stringify({ type: 'undo' }));
  current = await next();
  assert.equal(selectedOpening(najdorf, openingMatches(openings, current.fen)).ply, najdorf.uci.length - 1);
  ws.send(JSON.stringify({ type: 'reset' }));
  current = await next();
  const london = openings.byName.get('London System');
  assert(london);
  for (const uci of ['g1f3', 'g8f6', 'd2d4', 'g7g6', 'c1f4']) {
    ws.send(JSON.stringify({ type: 'move', uci }));
    current = await next();
    assert.equal(current.type, 'position');
  }
  const transposedMatches = openingMatches(openings, current.fen);
  assert.equal(selectedOpening(london, transposedMatches).ply, 5);
  assert.equal(recognizedOpening(transposedMatches).name, 'London System');
  ws.send(JSON.stringify({ type: 'reset' }));
  current = await next();
  for (const uci of ['f2f3', 'e7e5', 'g2g4']) {
    ws.send(JSON.stringify({ type: 'move', uci }));
    current = await next();
    assert.equal(current.type, 'position');
  }
  assert(current.tactical_moves.some(move => move.uci === 'd8h4' && move.kind === 'mate'));
  ws.send(JSON.stringify({ type: 'move', uci: 'd8h4' }));
  current = await next();
  assert.match(current.outcome, /Победили чёрные/);
  assert.equal(current.tactical_moves.length, 0);
  ws.send(JSON.stringify({ type: 'reset' }));
  assert.equal((await next()).outcome, null);
  ws.send(JSON.stringify({ type: 'move', uci: 'e2e4' }));
  const beforeResign = await next();
  ws.send(JSON.stringify({ type: 'resign' }));
  const resigned = await next();
  assert.equal(resigned.fen, beforeResign.fen);
  assert.match(resigned.outcome, /Чёрные сдались\. Победили белые/);
  assert.equal(resigned.legal_moves.length, 0);
  assert.equal(resigned.history.at(-1).kind, 'resign');
  ws.send(JSON.stringify({ type: 'move', uci: 'e7e5' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'resign' }));
  assert.equal((await next()).type, 'error');
  ws.send(JSON.stringify({ type: 'undo' }));
  assert.equal((await next()).outcome, null);
  console.log('Black defense suggestions and tactical mate in one: OK');
  console.log('Opening library, square filtering for both colors, preview positions, Russian search, move guidance, undo and transpositions: OK');
  console.log(`${new URL(base).protocol === 'https:' ? 'HTTPS' : 'HTTP'}, API, OpenAPI, JWT rejection and WebSocket move validation: OK`);
} finally { ws.close(); clearTimeout(timer); }

const cards = new WebSocket(base.replace(/^http/, 'ws') + '/api/ws?mode=28card');
const cardMessages = [];
let cardWaiter;
cards.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (cardWaiter) { const resolve = cardWaiter; cardWaiter = undefined; resolve(message); }
  else cardMessages.push(message);
};
const cardTimer = setTimeout(() => { console.error('28card smoke timeout'); process.exit(1); }, 15000);
const nextCard = () => cardMessages.length ? Promise.resolve(cardMessages.shift()) : new Promise(resolve => { cardWaiter = resolve; });
const act = async message => {
  cards.send(JSON.stringify(message));
  return nextCard();
};
try {
  let current = await nextCard();
  assert.equal(current.player_decks.white.deck_remaining, 14);
  assert.equal(current.player_decks.black.deck_remaining, 14);
  current = await act({ type: 'draw_card' });
  assert.equal(current.player_decks.white.deck_remaining, 13);
  assert.equal(current.player_decks.black.deck_remaining, 14);
  const rejectedCard = current.active_card;
  assert(current.can_redraw);
  current = await act({ type: 'redraw_card' });
  assert.notDeepEqual(current.active_card, rejectedCard);
  assert.deepEqual(current.player_decks.white.last_discard, rejectedCard);
  assert.equal(current.player_decks.white.deck_remaining, 12);
  assert.equal(current.player_decks.white.discard_count, 1);
  assert.deepEqual(current.redraws_used, { white: true, black: false });
  assert.equal((await act({ type: 'redraw_card' })).type, 'error');
  const firstRank = current.active_card.rank;
  current = await act({ type: 'move', uci: 'e2e4' });
  if (current.can_end_series) {
    if (firstRank === 'A') {
      assert(current.legal_moves.includes('g1f3'));
      assert(current.legal_moves.includes('e4e5'));
    } else {
      assert(!current.legal_moves.includes('e4e5'));
      assert.equal((await act({ type: 'move', uci: 'e4e5' })).type, 'error');
    }
    current = await act({ type: 'end_series' });
    assert.equal(current.history.at(-1).kind, 'end_series');
  }
  assert.equal(current.fen.split(' ')[1], 'b');
  assert.equal(current.player_decks.white.discard_count, 2);
  current = await act({ type: 'draw_card' });
  assert.equal(current.player_decks.black.deck_remaining, 13);
  assert(current.can_redraw);
  current = await act({ type: 'redraw_card' });
  assert.deepEqual(current.redraws_used, { white: true, black: true });
  current = await act({ type: 'move', uci: 'd7d5' });
  if (current.can_end_series) current = await act({ type: 'end_series' });
  current = await act({ type: 'draw_card' });
  const remaining = current.moves_remaining;
  current = await act({ type: 'move', uci: 'e4d5' });
  if (remaining > 1) {
    assert.equal(current.type, 'check_confirmation');
    assert.equal(current.reason, 'capture');
    assert.equal(current.forfeited_moves, remaining - 1);
    current = await act({ type: 'move', uci: 'e4d5', confirm_check: true });
  }
  assert.equal(current.type, 'position');
  assert.equal(current.fen.split(' ')[1], 'b');
  assert.equal(current.active_card, null);
  assert.equal(current.player_decks.white.discard_count, 3);
  assert.equal(current.player_decks.black.discard_count, 2);
  assert(current.captured_pieces.includes('bP'));
  assert.equal(current.classic_stats.last_capture.first_blood, true);
  assert.equal(current.classic_stats.last_capture.streak, 1);
  current = await act({ type: 'draw_card' });
  current = await act({ type: 'move', uci: 'c7c6' });
  if (current.can_end_series) current = await act({ type: 'end_series' });
  current = await act({ type: 'draw_card' });
  current = await act({ type: 'move', uci: 'd5c6', confirm_check: true });
  assert.equal(current.classic_stats.last_capture.streak, 2);
  assert.equal(current.classic_stats.last_capture.first_blood, false);
  const pawn = current.classic_stats.pieces.find(piece => piece.start_square === 'e2');
  assert.equal(pawn.kills, 2);
  assert.equal(pawn.square, 'c6');
  assert.equal(current.classic_stats.material.at(-1).balance, 2);
  current = await act({ type: 'resign' });
  assert(current.outcome);
  assert.equal(current.classic_stats.pieces.find(piece => piece.start_square === 'e2').streak, 2);
  console.log('28card training: independent decks, series rules and capture handover OK');
  console.log('28card statistics: first blood, double kill, material and final results OK');
} finally { cards.close(); clearTimeout(cardTimer); }

// Isolated confirmed fixtures; setup deletes their outbox records atomically to avoid test emails.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { compatibleOpenings, indexCatalog, openingMatches, selectedOpening } from '../apps/web/src/utils/openings.ts';
if (!process.env.CHESS_TLS_READY) {
  const root=execFileSync('mkcert',['-CAROOT'],{encoding:'utf8'}).trim();
  const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url),...process.argv.slice(2)],{env:{...process.env,NODE_EXTRA_CA_CERTS:join(root,'rootCA.pem'),CHESS_TLS_READY:'1'},stdio:'inherit'});
  process.exit(result.status ?? 1);
}
const env=Object.fromEntries(readFileSync(new URL('../infra/supabase/runtime/.env',import.meta.url),'utf8').split('\n').filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const authBase='http://127.0.0.1:8000/auth/v1';
const base='https://localhost:3443';
const admin={apikey:env.SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SERVICE_ROLE_KEY}`,'Content-Type':'application/json'};
const fixtures=[];const sockets=[];let success=false;
const timeout=setTimeout(()=>{console.error('Friends integration timeout');process.exit(1)},180000);
function sql(query){return execFileSync('docker',['exec','-i','chess-supabase-db','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],{input:query,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();}
async function api(path,user,method='GET',body){const response=await fetch(base+'/api/rooms'+path,{method,headers:{...(user?{Authorization:`Bearer ${user.token}`} : {}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};}
async function favoriteApi(user, method='GET', query='', body){
 const response=await fetch('http://127.0.0.1:8000/rest/v1/opening_favorites'+query,{method,headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${user.token}`,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=representation'},body:body?JSON.stringify(body):undefined});
 return {status:response.status,data:await response.json().catch(()=>null)};
}
class Client {
 constructor(room,user){
  this.queue=[];this.waiters=[];this.latest=null;
  this.socket=new WebSocket(`${base.replace('https:','wss:')}/api/rooms/${room}/ws`);
  sockets.push(this);
  this.socket.onopen=()=>this.socket.send(JSON.stringify({type:'authenticate',token:user.token}));
  this.socket.onmessage=({data})=>{const message=JSON.parse(data);if(message.type==='position')this.latest=message;const waiter=this.waiters.shift();if(waiter)waiter(message);else this.queue.push(message)};
  this.socket.onerror=()=>{};
 }
 next(){if(this.queue.length)return Promise.resolve(this.queue.shift());return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(new Error('WebSocket response timeout')),15000);this.waiters.push(message=>{clearTimeout(t);resolve(message)})})}
 send(command,revision=this.latest.room.revision){this.socket.send(JSON.stringify({type:'action',revision,command}))}
 close(){this.socket.close()}
}
async function position(client){const message=await client.next();assert.equal(message.type,'position');return message}
async function rejected(client,command,revision){client.send(command,revision);assert.equal((await client.next()).type,'error');return position(client)}
try {
 for(const name of ['Алиса','Борис','Вера']){
  const fixture={email:`friend-smoke-${randomUUID()}@example.com`,password:randomUUID()+'aA1!',name};
  const response=await fetch(authBase+'/admin/users',{method:'POST',headers:admin,body:JSON.stringify({email:fixture.email,password:fixture.password,email_confirm:false,user_metadata:{display_name:`Тест ${name}`}})});
  assert.equal(response.status,200);fixture.id=(await response.json()).id;assert.match(fixture.id,/^[a-f0-9-]{36}$/);fixtures.push(fixture);
 }
 const ids=fixtures.map(f=>`'${f.id}'`).join(',');
 sql(`begin; update auth.users set email_confirmed_at=now() where id in (${ids}); delete from chess_private.registration_notifications where user_id in (${ids}); commit;`);
 for(const fixture of fixtures){const response=await fetch(authBase+'/token?grant_type=password',{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:fixture.email,password:fixture.password})});assert.equal(response.status,200);fixture.token=(await response.json()).access_token;}
 const [alice,bob,eve]=fixtures;
 const favorite={user_id:alice.id,opening_name:'Italian Game'};
 const conflict='?on_conflict=user_id,opening_name';
 assert((await favoriteApi(alice,'POST',conflict,favorite)).status<300);
 assert((await favoriteApi(alice,'POST',conflict,favorite)).status<300);
 assert.equal((await favoriteApi(alice)).data.length,1);
 assert.deepEqual((await favoriteApi(bob)).data,[]);
 assert((await favoriteApi(bob,'POST',conflict,favorite)).status>=400);
 assert.deepEqual((await favoriteApi(bob,'DELETE',`?user_id=eq.${alice.id}`)).data,[]);
 assert.equal((await favoriteApi(alice)).data[0].opening_name,'Italian Game');
 console.log('Favorites: account persistence, idempotent save and private access OK');
 assert.equal((await api('',null)).status,401,'rooms require authentication');
 const created=await api('',alice,'POST',{color:'white'});assert.equal(created.status,200);const room=created.data;assert.equal(room.your_color,'white');assert.equal(room.mode,'28card');assert(room.waiting);
 const a=new Client(room.id,alice);await position(a);assert(!a.latest.room.can_act);
 await rejected(a,{type:'draw_card'});
 assert.equal((await api(`/${room.id}/join`,bob,'POST')).status,200);
 await position(a);assert(a.latest.room.can_act);
 const b=new Client(room.id,bob);await position(b);assert.equal(b.latest.room.your_color,'black');assert(!b.latest.room.can_act);
 assert.equal((await api(`/${room.id}/join`,eve,'POST')).status,409,'third player cannot claim a seat');
 const outsider=new Client(room.id,eve);assert.equal((await outsider.next()).type,'error');outsider.close();
 await rejected(b,{type:'draw_card'});
 a.send({type:'draw_card'});await Promise.all([position(a),position(b)]);assert.deepEqual(a.latest.active_card,b.latest.active_card);
 assert.equal(a.latest.player_decks.white.deck_remaining,13);
 assert.equal(a.latest.player_decks.black.deck_remaining,14);
 const rejectedCard=a.latest.active_card;
 a.send({type:'redraw_card'});await Promise.all([position(a),position(b)]);
 assert.deepEqual(a.latest.redraws_used,{white:true,black:false});
 assert.deepEqual(a.latest.redraws_used,b.latest.redraws_used);
 assert.notDeepEqual(a.latest.active_card,rejectedCard);
 assert.deepEqual(a.latest.player_decks.white.last_discard,rejectedCard);
 a.send({type:'redraw_card'});assert.equal((await a.next()).type,'error');
 const steps=a.latest.moves_remaining;
 const moves=['g1f3','b1c3','e2e4','d2d4'];
 for(let step=0;step<steps;step++){
  const uci=moves[step];assert(a.latest.legal_moves.includes(uci));
  a.send({type:'move',uci});await Promise.all([position(a),position(b)]);assert.equal(a.latest.fen,b.latest.fen);
 }
 assert(b.latest.room.can_act);assert(!a.latest.room.can_act);
 a.send({type:'seek',index:1});await position(a);assert(a.latest.room.reviewing);assert.equal(a.latest.history_index,1);
 b.send({type:'draw_card'});await Promise.all([position(a),position(b)]);assert.equal(a.latest.history_index,1);assert.equal(b.latest.history_index,b.latest.history_length);assert(a.latest.history_length>1);
 await rejected(a,{type:'move',uci:'g1f3'});
 a.send({type:'seek',index:b.latest.history_length});await position(a);assert(!a.latest.room.reviewing);assert.equal(a.latest.fen,b.latest.fen);
 b.send({type:'redraw_card'});await Promise.all([position(a),position(b)]);
 assert.deepEqual(b.latest.redraws_used,{white:true,black:true});
 await rejected(b,{type:'move',uci:'g8f6'},b.latest.room.revision-1);
 const beforeTakeback=b.latest;
 b.send({type:'move',uci:'g8f6'});await Promise.all([position(a),position(b)]);assert.equal(a.latest.fen,b.latest.fen);
 a.send({type:'reset'});assert.equal((await a.next()).type,'error');
 console.log('Friends: synchronized turns, access checks and private history OK');
 const afterMove=b.latest;
 b.send({type:'request_takeback'});
 await Promise.all([position(a),position(b)]);
 assert.equal(a.latest.room.takeback_requested_by,'black');
 assert.equal(a.latest.fen,afterMove.fen,'request does not change board');
 assert(!a.latest.room.can_act && !b.latest.room.can_act);
 b.send({type:'respond_takeback',accept:true});
 assert.equal((await b.next()).type,'error','requester cannot accept their own request');
 a.send({type:'respond_takeback',accept:false});
 await Promise.all([position(a),position(b)]);
 assert.equal(b.latest.room.takeback_requested_by,null);
 assert.equal(b.latest.fen,afterMove.fen,'decline does not change board');
 b.send({type:'request_takeback'});
 await Promise.all([position(a),position(b)]);
 b.send({type:'cancel_takeback'});
 await Promise.all([position(a),position(b)]);
 assert.equal(a.latest.room.takeback_requested_by,null);
 b.send({type:'request_takeback'});
 await Promise.all([position(a),position(b)]);
 a.send({type:'seek',index:beforeTakeback.history_index});
 await position(a);
 assert(a.latest.room.reviewing);
 assert.equal(b.latest.fen,afterMove.fen,'private preview does not move opponent board');
 a.send({type:'respond_takeback',accept:true});
 await Promise.all([position(a),position(b)]);
 assert.equal(a.latest.fen,beforeTakeback.fen);
 assert.equal(b.latest.fen,beforeTakeback.fen);
 assert.equal(b.latest.moves_remaining,beforeTakeback.moves_remaining);
 assert.deepEqual(b.latest.active_card,beforeTakeback.active_card);
 assert.equal(b.latest.history_length,beforeTakeback.history_length);
 assert.equal(b.latest.room.takeback_requested_by,null);
 assert(!a.latest.room.reviewing && !b.latest.can_redo);
 console.log('Friends: consent, decline, cancel and synchronized takeback OK');
 const saved={fen:b.latest.fen,active:b.latest.active_card,remaining:b.latest.moves_remaining,history:b.latest.history_length,redraws:b.latest.redraws_used};
 const black=(await api('',alice,'POST',{color:'black'})).data;assert.equal(black.your_color,'black');
 const joined=(await api(`/${black.id}/join`,bob,'POST')).data;assert.equal(joined.your_color,'white');
 const random=(await api('',alice,'POST',{color:'random'})).data;assert(['white','black'].includes(random.your_color));
 assert.equal(new Set([room.id,black.id,random.id]).size,3);
 const listed=await api('',alice);assert.equal(listed.status,200);assert(listed.data.some(r=>r.id===room.id)&&listed.data.some(r=>r.id===black.id)&&listed.data.some(r=>r.id===random.id));
 const classic=(await api('',alice,'POST',{color:'white',mode:'classic'})).data;assert.equal(classic.mode,'classic');
 const openingIndex=indexCatalog(JSON.parse(readFileSync(new URL('../apps/web/public/openings.json',import.meta.url),'utf8')));
 const italian=openingIndex.byName.get('Italian Game');
 assert(italian);
 assert.equal((await api(`/${classic.id}/join`,bob,'POST')).data.mode,'classic');
 const classicA=new Client(classic.id,alice);const classicB=new Client(classic.id,bob);
 await Promise.all([position(classicA),position(classicB)]);
 assert.equal(classicA.latest.mode,'classic');assert.equal(classicB.latest.room.mode,'classic');
 assert.equal(classicA.latest.legal_moves.length,20);assert(!classicA.latest.can_draw);
 classicA.send({type:'draw_card'});assert.equal((await classicA.next()).type,'error');
 classicA.send({type:'move',uci:'e2e4'});await Promise.all([position(classicA),position(classicB)]);
 assert.equal(classicA.latest.fen,classicB.latest.fen);assert(classicB.latest.room.can_act);
 assert(!classicB.latest.room.can_request_takeback, 'black has no move to take back yet');
 for(const client of [classicA,classicB]){
  const matches=openingMatches(openingIndex,client.latest.fen);
  assert.equal(selectedOpening(italian,matches).ply,1);
  assert(compatibleOpenings(matches,client.latest.legal_moves).some(match=>match.line.name==='Sicilian Defense'));
 }
 await rejected(classicA,{type:'move',uci:'d2d4'});
 classicB.send({type:'move',uci:'e7e5'});await Promise.all([position(classicA),position(classicB)]);
 assert.equal(classicA.latest.fen,classicB.latest.fen);assert(classicA.latest.room.can_act);
 assert.equal(selectedOpening(italian,openingMatches(openingIndex,classicA.latest.fen)).ply,2);
 assert.equal(classicA.latest.history_length,2);assert(classicA.latest.history.every(entry=>entry.card===null));
 assert((await api('',alice)).data.some(r=>r.id===classic.id&&r.mode==='classic'));
 const classicFen=classicA.latest.fen;
 classicA.send({type:'request_takeback'});await Promise.all([position(classicA),position(classicB)]);
 classicB.send({type:'respond_takeback',accept:true});await Promise.all([position(classicA),position(classicB)]);
 for(const client of [classicA,classicB]){
  assert.equal(client.latest.history_length,0,'white takeback removes both the white move and black reply');
  assert.equal(client.latest.classic_stats.material.length,1);
  assert.equal(client.latest.classic_stats.pieces.length,32);
 }
 assert(classicA.latest.room.can_act);
 classicA.send({type:'move',uci:'e2e4'});await Promise.all([position(classicA),position(classicB)]);
 classicB.send({type:'move',uci:'e7e5'});await Promise.all([position(classicA),position(classicB)]);
 classicA.send({type:'request_takeback'});await Promise.all([position(classicA),position(classicB)]);
 assert.equal(classicB.latest.room.takeback_requested_by,'white');
 classicB.send({type:'resign'});await Promise.all([position(classicA),position(classicB)]);
 for(const client of [classicA,classicB]){
  assert.equal(client.latest.fen,classicFen);
  assert.match(client.latest.outcome,/Чёрные сдались\. Победили белые/);
  assert(client.latest.room.finished);
  assert(!client.latest.room.can_act && !client.latest.room.can_request_takeback);
  assert.equal(client.latest.room.takeback_requested_by,null);
  assert.equal(client.latest.history.at(-1).kind,'resign');
 }
 await rejected(classicA,{type:'move',uci:'d2d4'});
 await rejected(classicB,{type:'resign'});
 assert(!(await api('',alice)).data.some(r=>r.id===classic.id));
 const cardResign=(await api('',alice,'POST',{color:'black',mode:'28card'})).data;
 const cardResignA=new Client(cardResign.id,alice);await position(cardResignA);
 await rejected(cardResignA,{type:'resign'});
 await api(`/${cardResign.id}/join`,bob,'POST');await position(cardResignA);
 const cardResignB=new Client(cardResign.id,bob);await position(cardResignB);
 for(const [client,uci] of [[cardResignB,'e2e4'],[cardResignA,'d7d5'],[cardResignB,'e4d5'],[cardResignA,'c7c6'],[cardResignB,'d5c6']]){
  client.send({type:'draw_card'});await Promise.all([position(cardResignA),position(cardResignB)]);
  client.send({type:'move',uci,confirm_check:true});await Promise.all([position(cardResignA),position(cardResignB)]);
  if(client.latest.can_end_series){client.send({type:'end_series'});await Promise.all([position(cardResignA),position(cardResignB)])}
  assert.deepEqual(cardResignA.latest.classic_stats,cardResignB.latest.classic_stats);
 }
 assert.equal(cardResignA.latest.classic_stats.last_capture.streak,2);
 const cardFinalStats=cardResignA.latest.classic_stats;
 cardResignA.send({type:'resign'});await Promise.all([position(cardResignA),position(cardResignB)]);
 assert(cardResignA.latest.room.finished);
 assert.match(cardResignA.latest.outcome,/Чёрные сдались\. Победили белые/);
 assert.deepEqual(cardResignA.latest.classic_stats.pieces,cardFinalStats.pieces);
 cardResignA.close();cardResignB.close();
 classicA.close();classicB.close();
 a.close();b.close();
 console.log('Friends: classic and card modes, side choices and multiple active games OK; checking restart');
 execFileSync('docker',['compose','restart','server'],{stdio:'pipe'});
 for(let attempt=0;attempt<60;attempt++){try{if((await fetch(base+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,1000));}
 const rejoined=new Client(room.id,bob);await position(rejoined);assert.equal(rejoined.latest.fen,saved.fen);assert.deepEqual(rejoined.latest.active_card,saved.active);assert.equal(rejoined.latest.moves_remaining,saved.remaining);assert.equal(rejoined.latest.history_length,saved.history);assert.deepEqual(rejoined.latest.redraws_used,saved.redraws);rejoined.close();
 const classicRejoined=new Client(classic.id,alice);await position(classicRejoined);assert.equal(classicRejoined.latest.fen,classicFen);assert.equal(classicRejoined.latest.mode,'classic');assert.equal(classicRejoined.latest.history_length,3);assert(classicRejoined.latest.room.finished);assert.match(classicRejoined.latest.outcome,/Чёрные сдались/);classicRejoined.close();
 const cardRejoined=new Client(cardResign.id,alice);await position(cardRejoined);assert.deepEqual(cardRejoined.latest.classic_stats.pieces,cardFinalStats.pieces);assert(cardRejoined.latest.room.finished);cardRejoined.close();
 assert.equal((await favoriteApi(alice)).data[0].opening_name,'Italian Game');
 assert.equal((await favoriteApi(alice,'DELETE','?opening_name=eq.Italian%20Game')).data.length,1);
 assert.deepEqual((await favoriteApi(alice)).data,[]);
 console.log('Friends: resignation in both modes and favorite removal OK');
 if(process.argv.includes('--keep'))writeFileSync('/tmp/chess-friend-fixtures.json',JSON.stringify({users:fixtures,rooms:{main:room.id,black:black.id,random:random.id}}),{mode:0o600});
 console.log('Friends: side choice, unique IDs, multiple rooms, authenticated seats, turn/revision protection, synchronized moves, private history and persistence across server restart OK');
 success=true;
} finally {
 for(const socket of sockets)socket.close();clearTimeout(timeout);
 if(!success||!process.argv.includes('--keep'))for(const fixture of fixtures){if(fixture.id)await fetch(`${authBase}/admin/users/${fixture.id}`,{method:'DELETE',headers:admin})}
}

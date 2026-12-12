// Creates one disposable user without sending an OTP to a third-party address.
// A clearly labelled registration notification is delivered to REGISTRATION_NOTIFY_EMAIL.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const env = Object.fromEntries(readFileSync(new URL('../infra/supabase/runtime/.env', import.meta.url), 'utf8').split('\n').filter(l=>l && !l.startsWith('#') && l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const base='http://127.0.0.1:8000/auth/v1';
const admin={apikey:env.SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SERVICE_ROLE_KEY}`,'Content-Type':'application/json'};
const publicHeaders={apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'};
const email=`registration-test-${randomUUID()}@example.com`;
const password=randomUUID()+'aA1!';
let id;
function sql(query){return execFileSync('docker',['exec','-i','chess-supabase-db','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],{input:query,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();}
async function post(path,body,headers=publicHeaders){const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});return {response,data:await response.json()};}
try {
 const generated=await post('/admin/generate_link',{type:'signup',email,password,data:{display_name:'Тест регистрации — можно игнорировать'}},admin);
 assert.equal(generated.response.status,200,'create disposable unconfirmed signup');
 id=generated.data.id ?? generated.data.user?.id;
 assert.match(id,/^[a-f0-9-]{36}$/);
 const code=generated.data.email_otp;
 assert.match(code,/^\d{6}$/,'six-digit code');
 assert.equal(sql(`select count(*) from chess_private.registration_notifications where user_id='${id}';`),'0','no notification before confirmation');
 // The fallback nickname and queue transaction are tested without committing or sending mail.
 sql(`begin; update auth.users set raw_user_meta_data='{}',email_confirmed_at=now() where id='${id}'; do $$ begin if (select display_name from public.profiles where id='${id}') <> 'Игрок' then raise exception 'fallback nickname'; end if; end $$; rollback;`);
 const wrong=code==='000000'?'111111':'000000';
 assert.notEqual((await post('/verify',{type:'email',email,token:wrong})).response.status,200,'reject incorrect code');
 const verified=await post('/verify',{type:'email',email,token:code});
 assert.equal(verified.response.status,200,'confirm code');
 assert(verified.data.access_token,'authenticated session');
 assert.equal(sql(`select count(*) from chess_private.registration_notifications where user_id='${id}';`),'1','one queued notification');
 assert.equal(sql(`select display_name from public.profiles where id='${id}';`),'Тест регистрации — можно игнорировать','nickname saved');
 assert.notEqual((await post('/verify',{type:'email',email,token:code})).response.status,200,'reject code replay');
 assert.equal((await post('/token?grant_type=password',{email,password})).response.status,200,'password login');
 assert.equal(sql(`select count(*) from chess_private.registration_notifications where user_id='${id}';`),'1','no duplicate notification');
 sql(`begin; set local role anon; do $$ begin begin perform 1 from chess_private.registration_notifications; raise exception 'queue must be private'; exception when insufficient_privilege then null; end; end $$; rollback;`);
 let delivered=false;
 for(let attempt=0;attempt<30;attempt++){
  if(sql(`select sent_at is not null from chess_private.registration_notifications where user_id='${id}';`)==='t'){delivered=true;break;}
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
 assert(delivered,'notification accepted by SMTP');
 console.log('Registration: 6-digit OTP, incorrect/replayed code rejection, session, password login, optional nickname, private queue and SMTP notification OK');
} finally {
 if(id){const response=await fetch(`${base}/admin/users/${id}`,{method:'DELETE',headers:admin});assert(response.ok,'disposable user cleanup');}
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import api from '../worker/index.mjs';
import {site,round} from '../app/config.ts';
import {categories, count, valid} from '../app/model.ts';

function database(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('worker/schema.sql','utf8'));
 return {prepare(sql){
   const q=db.prepare(sql);
   const bind=(...a)=>({first:()=>q.get(...a),run:()=>q.run(...a),all:()=>({results:q.all(...a)})});
   return {...bind(),bind};
 }, batch:queries=>queries.map(q=>q.run())};
}
const origin=new URL(site).origin;
const answers=['skate','none','skip','snap','voice'].map(pick=>({pick,reason:''}));
test('five independent categories, skips excluded, ties do not win',()=>{
 assert.equal(categories.length,5);
 assert.equal(new Set(categories.flatMap(c=>c.entries.map(e=>e.id))).size,15);
 assert.ok(valid(answers));assert.ok(!valid(answers.slice(1)));
 const a=structuredClone(answers);a[0].pick='none';
 const t=count([answers,a]);
 assert.equal(t[0].winner,-1);assert.equal(t[1].winner,3);assert.equal(t[2].total,0);
});
test('OAuth, voting, tally and session invalidation',async(t)=>{
 const env={DB:database(),GITHUB_CLIENT_SECRET:'for-local-tests-only'};
 const call=(path,method='GET',data,token,source=origin)=>{
   const body=data===undefined?undefined:JSON.stringify(data);
   return api.fetch(new Request('https://example.org/'+path,{method,body,headers:{
     origin:source,'content-type':'application/json','content-length':String(Buffer.byteLength(body??'')),authorization:'Bearer '+token
   }}),env);
 };
 let voter=42;
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   if(url==='https://github.com/login/oauth/access_token'){
     assert.equal(opts.body.get('redirect_uri'),site);
     assert.ok(opts.body.get('code_verifier'));
     return Response.json({access_token:'test-identity'});
   }
   assert.equal(url,'https://api.github.com/user');
   assert.equal(opts.headers.Authorization,'Bearer test-identity');
   return Response.json({id:voter,login:'user'+voter});
 });
 const login=async()=>(await (await call('session','POST',{code:'a'.repeat(20),verifier:'a'.repeat(43)})).json()).session;
 assert.equal((await call('health')).status,200);
 assert.equal((await call('ballot')).status,401);
 const sid=await login();assert.ok(sid);
 assert.equal((await call('ballot','GET',undefined,sid,'https://example.org')).status,403);
 const cast=(a,p=0,s=sid,r=round)=>call('ballot','POST',{answers:a,previous:p,round:r},s);
 const tally=async()=>(await (await call('ballot?view=tally','GET',undefined,sid)).json()).tally;
 assert.equal((await call('ballot?view=tally','GET',undefined,sid)).status,403);
 assert.equal((await cast(answers,0,sid,'live')).status,403);
 assert.equal((await cast(answers.map(()=>({pick:'skip',reason:''})))).status,400);
 assert.equal((await cast(answers.toReversed())).status,400);
 const saved=await (await cast(answers)).json();assert.ok(saved.updated);
 assert.equal((await cast(answers)).status,409);
 const edit=structuredClone(answers);edit[0].pick='motor';edit[0].reason='好看';
 assert.equal((await cast(edit,saved.updated,await login())).status,200);
 assert.equal((await cast(answers,saved.updated)).status,409);
 assert.deepEqual(await tally(),count([edit]));
 voter=43;const other=await login();
 assert.deepEqual(await (await call('ballot','GET',undefined,other)).json(),{saved:null});
 assert.equal((await cast(answers,0,other)).status,200);
 assert.deepEqual(await tally(),count([edit,answers]));
 assert.equal((await call('session','DELETE',undefined,sid)).status,200);
 assert.equal((await call('ballot','GET',undefined,sid)).status,401);
});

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
const first=categories.map(c=>({pick:c.entries[0].id,reason:''}));
const answers=structuredClone(first);
answers[1].pick='none';
answers[2].pick='skip';
const priorRounds=['abas-2026-trial-1','abas-2026-trial-2'];
const ballot='ballot?round='+round;
const results=ballot+'&view=tally';

test('V3 categories allow their own entries and keep No Award at the end',()=>{
 assert.equal(round,'abas-2026-trial-3');
 assert.deepEqual(categories.map(c=>c.entries.length),[9,2,5,8,4]);
 const ids=categories.flatMap(c=>c.entries.map(e=>e.id));
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(ids.every(id=>id && !['none','skip'].includes(id)));
 for(const [i,{entries}] of categories.entries()){
   const sample=structuredClone(first);
   for(const [j,entry] of entries.entries()){
     sample[i].pick=entry.id;
     assert.ok(valid(sample));
     const section=count([sample])[i];
     assert.equal(section.winner,j);
     assert.equal(section.votes.length,entries.length+1);
   }
   sample[i].pick='none';
   assert.equal(count([sample])[i].winner,entries.length);
   sample[i].pick=categories[(i+1)%categories.length].entries[0].id;
   assert.equal(valid(sample),false);
 }
});
test('skips excluded, No Award counts, ties do not win',()=>{
 assert.ok(valid(answers));assert.ok(!valid(answers.slice(1)));
 const a=structuredClone(answers);a[0].pick='none';
 const t=count([answers,a]);
 assert.equal(t[0].winner,-1);assert.equal(t[0].total,2);
 assert.equal(t[1].winner,categories[1].entries.length);assert.equal(t[1].total,2);
 assert.equal(t[2].total,0);assert.equal(t[2].winner,-1);
});
test('OAuth, round isolation, voting, tally and session invalidation',async(t)=>{
 const env={DB:database(),GITHUB_CLIENT_SECRET:'for-local-tests-only'};
 const call=(path,method='GET',data,token,source=origin)=>{
   const body=data===undefined?undefined:JSON.stringify(data);
   return api.fetch(new Request('https://example.org/'+path,{method,body,headers:{
     origin:source,'content-type':'application/json','content-length':String(Buffer.byteLength(body??'')),authorization:'Bearer '+token
   }}),env);
 };
 let voter=42;
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   assert.equal(opts.redirect,'manual');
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
 assert.deepEqual(await (await call('health')).json(),{ready:true,round});
 assert.equal((await call('ballot')).status,401);
 const sid=await login();assert.ok(sid);
 assert.equal((await call(ballot,'GET',undefined,sid,'https://example.org')).status,403);
 const cast=(a,p=0,s=sid,r=round)=>call('ballot','POST',{answers:a,previous:p,round:r},s);
 const read=(path,s=sid)=>call(path,'GET',undefined,s);
 const tally=async()=>(await (await read(results)).json()).tally;
 // Neither earlier trial grants access to the V3 tally or pre-fills the new form.
 for(const priorRound of priorRounds){
   env.DB.prepare('INSERT INTO ballots VALUES(?,?,?,?)').bind(priorRound,String(voter),JSON.stringify(first),11).run();
   assert.equal((await cast(answers,11,sid,priorRound)).status,403);
 }
 const fresh=await read(ballot);
 assert.equal(fresh.headers.get('X-Ballot-Round'),round);
 assert.equal(fresh.headers.get('Access-Control-Expose-Headers'),'X-Ballot-Round');
 assert.deepEqual(await fresh.json(),{saved:null});
 assert.equal((await read(results)).status,403);
 assert.equal((await cast(answers,0,sid,'live')).status,403);
 assert.equal((await cast(answers.map(()=>({pick:'skip',reason:''})))).status,400);
 assert.equal((await cast(answers.toReversed())).status,400);
 const saved=await (await cast(answers)).json();assert.ok(saved.updated);
 assert.deepEqual(await (await read(ballot)).json(),{saved});
 assert.deepEqual(await tally(),count([answers]));
 const stalePaths=priorRounds.flatMap(r=>['ballot?round='+r,'ballot?round='+r+'&view=tally',results+'&round='+r]);
 for(const path of ['ballot','ballot?view=tally',...stalePaths]){
   const stale=await read(path);
   assert.equal(stale.status,403);
   assert.deepEqual(await stale.json(),{error:'round-closed'});
 }
 for(const priorRound of priorRounds){
   assert.equal((await cast(first,saved.updated,sid,priorRound)).status,403);
 }
 assert.equal((await cast(answers)).status,409);
 const edit=categories.map(c=>({pick:c.entries.at(-1).id,reason:''}));
 edit[0].reason='好看';
 assert.equal((await cast(edit,saved.updated,await login())).status,200);
 assert.equal((await cast(answers,saved.updated)).status,409);
 assert.deepEqual(await tally(),count([edit]));
 voter=43;const other=await login();
 assert.deepEqual(await (await read(ballot,other)).json(),{saved:null});
 assert.equal((await read(results,other)).status,403);
 assert.equal((await cast(answers,0,other)).status,200);
 assert.deepEqual(await tally(),count([edit,answers]));
 assert.equal((await call('session','DELETE',undefined,sid)).status,200);
 assert.equal((await read(ballot)).status,401);
 for(const priorRound of priorRounds){
   assert.equal(env.DB.prepare('SELECT updated FROM ballots WHERE round=? AND voter=?').bind(priorRound,'42').first().updated,11);
 }
});

test('The 2026 shortlist groups variations and excludes pending and reserve projects',()=>{
 const entries=categories.flatMap(c=>c.entries);
 assert.equal(entries.length,28);
 assert.equal(new Set(entries.map(e=>e.profile)).size,18);
 assert.equal(entries.filter(e=>e.image).length,27);
 assert.equal(entries.filter(e=>!e.image&&e.readme).length,1);
 assert.ok(entries.every(e=>e.author && e.handle && e.profile && (e.image || e.readme)));
 const models=categories.map(c=>c.entries.map(e=>Number(e.url.match(/models\/(\d+)/)?.[1]) || e.handle));
 assert.deepEqual(models,[
   [3456752,3452473,3464146,3456631,3512415,3466137,3776265,3636173,3613832],
   ['NJU-SOARLAB',3715214],
   [3924883,3881744,3604479,3784408,3831076],
   [3413204,3776358,3561234,3414160,3396901,3490248,3829078,3479938],
   ['kaposon-netizen','Xuerui-Wang-oss','Undefinedefity','mmaudet']
 ]);
 assert.equal(categories[2].entries.at(-1).id,'christmas');
 const series=entries.filter(e=>e.variants.length);
 assert.equal(series.length,1);
 assert.deepEqual(series[0].variants.map(v=>Number(v.url.match(/models\/(\d+)/)[1])),
   [3784408,3784413,3784449,3784450,3784455,3845522]);
 assert.equal(new Set(series[0].variants.map(v=>v.image)).size,6);
 for(const id of ['motor','vision','armor','3784413','3614899','3574444']){
   for(const i of categories.keys()){
     const draft=structuredClone(first);
     draft[i].pick=id;
     assert.equal(valid(draft,true),false);
   }
 }
});

test('Worker OAuth requests never follow redirects or create a session from one',async(t)=>{
 const env={DB:database(),GITHUB_CLIENT_SECRET:'local-test-only'};
 const attempt=()=>{
   const body=JSON.stringify({code:'a'.repeat(20),verifier:'b'.repeat(43)});
   return api.fetch(new Request('https://example.org/session',{method:'POST',body,
     headers:{origin,'content-type':'application/json','content-length':String(body.length)}
   }),env);
 };
 let atToken=true;
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   calls.push([url,opts.redirect]);
   if(!atToken && url==='https://github.com/login/oauth/access_token'){
     return Response.json({access_token:'local-test-only'});
   }
   return Response.redirect('https://example.org/unexpected',302);
 });
 assert.equal((await attempt()).status,502);
 atToken=false;
 assert.equal((await attempt()).status,401);
 assert.deepEqual(calls,[
   ['https://github.com/login/oauth/access_token','manual'],
   ['https://github.com/login/oauth/access_token','manual'],
   ['https://api.github.com/user','manual']
 ]);
 assert.equal(env.DB.prepare('SELECT count(*) AS n FROM sessions').first().n,0);
});

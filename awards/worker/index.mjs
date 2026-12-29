import {categories, valid, isVote, rankVotes} from '../app/model.ts';
import {clientId, site, round, closesAt, isClosed} from '../app/config.ts';
const origin = new URL(site).origin;
const reply = (body,status=200) => Response.json(body, {status,headers:{
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
  'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff',
  'Access-Control-Expose-Headers':'X-Ballot-Round', 'X-Ballot-Round':round,
  'Access-Control-Allow-Origin': origin, 'Vary':'Origin',
  'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':'Authorization, Content-Type', 'Access-Control-Max-Age':'600'
}});
const error=(status,message)=>reply({error:message},status);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=text=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)).then(hex);
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sessionSeconds=3600*6;
async function signIn(data,env) {
  if(!env.GITHUB_CLIENT_SECRET) return error(503,'login-unavailable');
  const {code,verifier} = data;
  if(typeof code!=='string' || !/^[a-zA-Z0-9_-]{8,200}$/.test(code) ||
    typeof verifier!=='string'||!/^[a-zA-Z0-9_-]{43,128}$/.test(verifier)) return error(400,'bad-code');
  const headers={'Accept':'application/json','User-Agent':'Awesome-Beni-Awards'};
  // Workers support manual redirects. Both requests reject any non-2xx response.
  const response=await fetch('https://github.com/login/oauth/access_token',{
    method:'POST',headers,redirect:'manual',body:new URLSearchParams({
      client_id:clientId,client_secret:env.GITHUB_CLIENT_SECRET,code,code_verifier:verifier,redirect_uri:site
    })
  });
  if(!response.ok) return error(502,'github-unavailable');
  const grant=await response.json();
  if(!grant.access_token) return error(401,'sign-in-failed');
  const identity=await fetch('https://api.github.com/user',{redirect:'manual',headers:{
    ...headers,Authorization:'Bearer '+grant.access_token
  }});
  if(!identity.ok) return error(401,'invalid-identity');
  const profile=await identity.json();
  if(!Number.isSafeInteger(profile.id)||profile.id<1) return error(401,'invalid-identity');
  // GitHub tokens are never stored or sent to the frontend.
  const session=random(), now=Date.now(), expires=now+sessionSeconds*1000;
  const voter=String(profile.id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(await digest(session),voter,expires)
  ]);
  return reply({session,expires,user:voter,login:profile.login});
}

async function aggregate(db) {
  // Only count selections. Reasons and account IDs stay in D1.
  const {results}=await db.prepare(`SELECT j.key AS category, json_extract(j.value, '$.pick') AS pick, count(*) AS n
    FROM ballots AS b, json_each(b.answers) AS j WHERE b.round=? GROUP BY j.key,pick`).bind(round).all();
  return categories.map(({entries},i)=>{
    const votes=[...entries.map(x=>x.id),'none'].map(key=>results.find(r=>r.category===i&&r.pick===key)?.n??0);
    return rankVotes(votes);
  });
}

async function handle(req,env) {
  const {pathname,searchParams}=new URL(req.url);
  if(pathname==='/health'&&req.method==='GET'){
    const ready=!!env.GITHUB_CLIENT_SECRET &&
      (await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('sessions','ballots')").first()).n===2;
    const serverNow=Date.now();
    return reply({ready,round,closesAt,serverNow,closed:isClosed(serverNow)},ready?200:503);
  }
  if(req.headers.get('origin')!==origin) return error(403,'origin');
  if(req.method==='OPTIONS')return reply({});
  if(!['/session','/ballot'].includes(pathname))return error(404,'not-found');
  let data,receivedAt;
  if(req.method==='POST') {
    if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return error(415,'json-only');
    const length=Number(req.headers.get('content-length'));
    if(!length||length>8192)return error(413,'bad-size');
    try {data=await req.json()} catch {return error(400,'invalid-json')}
    // Accept only a complete request received before the cutoff. Never trust a client timestamp.
    receivedAt=Date.now();
    if(!data||typeof data!=='object')return error(400,'invalid-body');
    if(pathname==='/session')return signIn(data,env);
  }
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization')||'')?.[1];
  if(!token)return error(401,'auth');
  const hash=await digest(token), db=env.DB;
  const row=await db.prepare('SELECT voter FROM sessions WHERE digest=? AND expires>?').bind(hash,Date.now()).first();
  if(!row)return error(401,'expired');
  const voter=row.voter;
  if(pathname==='/session'&&req.method==='DELETE'){
    await db.prepare('DELETE FROM sessions WHERE digest=?').bind(hash).run();
    return reply({ok:true});
  }
  if(pathname!=='/ballot')return error(405,'method');
  if(req.method==='GET'){
    const rounds=searchParams.getAll('round');
    if(rounds.length!==1 || rounds[0]!==round)return error(403,'round-closed');
    const current=await db.prepare('SELECT answers,updated FROM ballots WHERE round=? AND voter=?').bind(round,voter).first();
    if(searchParams.get('view')==='tally'){
      if(!current)return error(403,'tally-hidden');
      return reply({tally:await aggregate(db),closed:isClosed(Date.now())});
    }
    return reply({saved:current?{answers:JSON.parse(current.answers),updated:current.updated}:null});
  }
  if(req.method!=='POST')return error(405,'method');
  const {previous,answers}=data;
  if(data.round!==round)return error(403,'round-closed');
  if(isClosed(receivedAt))return error(410,'voting-closed');
  if(!valid(answers)||!answers.some(isVote)||!Number.isSafeInteger(previous)||previous<0)return error(400,'invalid-ballot');
  const clean=answers.map(({pick,reason})=>({pick,reason:reason.trim()}));
  const updated=Math.max(receivedAt,previous+1);
  const saved=previous===0?
    await db.prepare('INSERT INTO ballots VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING updated')
      .bind(round,voter,JSON.stringify(clean),updated).first():
    await db.prepare('UPDATE ballots SET answers=?, updated=? WHERE round=? AND voter=? AND updated=? RETURNING updated')
      .bind(JSON.stringify(clean),updated,round,voter,previous).first();
  return saved?reply({answers:clean,updated}):error(409,'conflict');
}
export default {async fetch(request,env) {
  try{return await handle(request,env)}catch{return error(503,'unavailable')}
}};

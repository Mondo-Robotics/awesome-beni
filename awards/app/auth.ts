import {clientId,site,round} from './config';

const base='https://awesome-beni-awards.drinktoomuchsax.workers.dev';
const key=round+':session', pending=round+':authorize';
export type Session={session:string,user:string,login:string,expires:number};
const base64=(bytes:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>base64(crypto.getRandomValues(new Uint8Array(32)).buffer);
let current:Session|null=null;

export async function startLogin(){
 const state=random(),verifier=random();
 const challenge=base64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
 const params=new URLSearchParams({client_id:clientId,redirect_uri:site,state,scope:'',code_challenge_method:'S256',code_challenge:challenge});
 sessionStorage.setItem(pending,JSON.stringify({state,verifier,time:Date.now()}));
 location.assign('https://github.com/login/oauth/authorize?'+params);
}

export async function connect(){
 const query=new URLSearchParams(location.search);
 if(query.has('code')||query.has('error')){
   history.replaceState(null,'',location.pathname);
   const attempt=JSON.parse(sessionStorage.getItem(pending)||'null');
   sessionStorage.removeItem(pending);
   if(query.has('error')||!attempt||!attempt.state||attempt.state!==query.get('state')||Date.now()-attempt.time>600000)throw Error();
   const response=await fetch(base+'/session',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({code:query.get('code'),verifier:attempt.verifier}),credentials:'omit',redirect:'error'});
   if(!response.ok)throw Error();
   current=await response.json() as Session;
   sessionStorage.setItem(key,JSON.stringify(current));
   localStorage.removeItem(round+':guest');
 }else{
   try {const prior=JSON.parse(sessionStorage.getItem(key)||'null'); if(prior?.expires>Date.now())current=prior;}catch{}
 }
 return current;
}
export async function request(path:string,opts:RequestInit={}){
 const headers=new Headers(opts.headers);
 if(current)headers.set('Authorization','Bearer '+current.session);
 const url=new URL(base+path);
 const reading=url.pathname==='/ballot' && (!opts.method||opts.method==='GET');
 if(reading)url.searchParams.set('round',round);
 const r=await fetch(url,{...opts,headers,redirect:'error',cache:'no-store',credentials:'omit'});
 // A cached pre-upgrade Worker could ignore the query and return the previous round.
 if(reading&&r.ok&&r.headers.get('X-Ballot-Round')!==round)throw Error('round-mismatch');
 if(r.status===401 && opts.method!=='DELETE'){
   sessionStorage.removeItem(key);
   sessionStorage.setItem(round+':expired','1');
   location.reload();
 }
 return r;
}
export async function logout(){
 try{await request('/session',{method:'DELETE',signal:AbortSignal.timeout(4000)})}
 finally {
   if(current)localStorage.removeItem(round+':'+current.user);
   sessionStorage.removeItem(key);sessionStorage.removeItem(round+':continue');
   location.replace(location.pathname);
 }
}

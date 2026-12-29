import {createRoot} from 'react-dom/client';
import {connect, type Session} from './auth';
import Awards from './awards';
import {round} from './config';

async function mount(){
 let me:Session|null=null, notice=false;
 try{
   me=await connect();
   notice=!!sessionStorage.getItem(round+':expired');
   sessionStorage.removeItem(round+':expired');
 }catch{notice=true}
 createRoot(document.getElementById('root')!).render(
   <Awards login={!me} account={me?.login||''} notice={notice} cacheKey={round+':'+(me?.user||'guest')}/>
 );
}
mount();

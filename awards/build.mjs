import {build} from 'esbuild';
import {cp,mkdir,writeFile,rm} from 'node:fs/promises';
const folder='dist/awards/2026';
await rm('dist',{recursive:true,force:true});
await mkdir(folder,{recursive:true});
await cp('public',folder,{recursive:true});
for(const f of ['index.html','globals.css'])await cp('app/'+f,folder+'/'+f);
await build({entryPoints:['app/main.tsx'],outfile:folder+'/main.js',
  bundle:true,format:'esm',target:'es2022',minify:true,legalComments:'linked',jsx:'automatic',
  define:{'process.env.NODE_ENV':'"production"'}});
for(const [path,target] of [['dist/index.html','./awards/2026/'],['dist/awards/index.html','./2026/']]){
 await writeFile(path,'<!doctype html><meta charset="utf-8"><title>ABAs 2026</title><meta http-equiv="refresh" content="0; url='+target+'"><a href="'+target+'">The Awesome Beni Awards 2026</a>');
}
await writeFile('dist/.nojekyll','');
console.log('Built '+folder);

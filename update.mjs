import {readFile,writeFile,rename} from 'node:fs/promises';
import {refresh,validCatalog} from './refresh.mjs';
const path=new URL('./catalog.json',import.meta.url);
const existing=JSON.parse(await readFile(path,'utf8'));
if(!validCatalog(existing))throw Error('Existing catalog is malformed; refusing to replace it');
const next=await refresh(existing);
if(!validCatalog(next))throw Error('New catalog malformed; refusing to replace it');
// Do not churn the repository just for timestamps or ETags. Publish when a source status or data changes;
// additionally publish check metadata at least once per day.
const comparable=(v)=>JSON.stringify({...v,generatedAt:undefined,sourceChecks:Object.fromEntries(Object.entries(v.sourceChecks??{}).map(([k,{checkedAt,etag,lastModified,...rest}])=>[k,rest]))});
const day=x=>x?.slice(0,10);
if(comparable(existing)!==comparable(next)||day(existing.generatedAt)!==day(next.generatedAt)){
 const tmp=new URL('./catalog.tmp.json',import.meta.url);await writeFile(tmp,JSON.stringify(next,null,2)+'\n');await rename(tmp,path);console.log('Catalog updated');
}else console.log('No material change');

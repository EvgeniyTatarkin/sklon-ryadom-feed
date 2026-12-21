import {baseline,refresh,validCatalog} from './refresh.mjs';
const key='verified-catalog-v1';
async function get(env){try{const c=await env.CATALOG.get(key,'json');return validCatalog(c)?c:baseline}catch{return baseline}}
export default {
 async fetch(req,env){const path=new URL(req.url).pathname;if(path!='/catalog.json')return new Response('Not found',{status:404});if(!['GET','HEAD'].includes(req.method))return new Response('Read only',{status:405,headers:{Allow:'GET, HEAD'}});const catalog=await get(env);return new Response(req.method==='HEAD'?null:JSON.stringify(catalog),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=120','X-Content-Type-Options':'nosniff'}})},
 async scheduled(_,env,ctx){ctx.waitUntil((async()=>{const catalog=await refresh(await get(env));await env.CATALOG.put(key,JSON.stringify(catalog))})())}
};

import baseline from './baseline.mjs';
export const sources = {
 sv:{url:'https://sviyaga-hills.com/aktualnaya-ezhednevnaya-informaciya',zone:'Europe/Moscow',adapter:'sv'},
 gub:{url:'https://t.me/s/gubaha_sport',zone:'Asia/Yekaterinburg',adapter:'telegram',channel:'gubaha_sport'},
 tak:{url:'https://t.me/s/takmansnow',zone:'Asia/Yekaterinburg',adapter:'telegram',channel:'takmansnow'},
 geb:{url:'https://t.me/s/gebrei_perm',zone:'Asia/Yekaterinburg',adapter:'telegram',channel:'gebrei_perm'},
 nec:{url:'https://kurortnechkino.ru/slopes-map',zone:'Europe/Samara',adapter:'undated'},
 abz:{url:'https://t.me/s/abzakovocom',zone:'Asia/Yekaterinburg',adapter:'review'},
 med:{url:'https://goramednaya.ru/',zone:'Europe/Moscow',adapter:'review'},
 yan:{url:'https://t.me/s/tatneft_zabota',zone:'Europe/Moscow',adapter:'review'},
 mrat:{url:'https://mratkino.ski-rb.ru/',zone:'Asia/Yekaterinburg',adapter:'review'},
 che:{url:'https://chekeril.ru/winter',zone:'Europe/Samara',adapter:'review'}
};
export function day(date, zone) {const f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}); const p=Object.fromEntries(f.formatToParts(date).map(x=>[x.type,x.value]));return [p.year,p.month,p.day].join('-')}
function decode(s){return s.replace(/&(?:nbsp|#160);/gi,' ').replace(/&quot;/gi,'"').replace(/&amp;/gi,'&').replace(/&#(\d{1,6});/g,(m,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):m)}
function lines(s){return decode(s.replace(/<!--[\s\S]*?-->/g,'').replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi,'').replace(/<\/?(?:div|p|br|li)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'')).split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean)}
const time=/\b(?:[01]?\d|2[0-3]):[0-5]\d\s*[-–—]\s*(?:[01]?\d|2[0-3]):[0-5]\d\b/;
const closure=/подъ[её]мник[иов]*\s+(?:не работают|не будут работать|не запускаются|закрыты)|(?:не запускаем|не запустим)\s+(?:подъ[её]мник[иов]*|канатн\w*\s+дорог\w*)|канатн[а-яё]+ дорог[а-яё]*\s+(?:не работ[а-яё]+|закрыт[а-яё]*)/iu;
export function parseSv(html,now){
 const found=html.match(/<div\s+class=["']content-body[^"']*["'][^>]*>([\s\S]*?)<\/section>/i); if(!found)return null;
 const l=lines(found[1]);const current=day(now,sources.sv.zone); const [y,m,d]=current.split('-');
 const valid=new RegExp('^Сегодня,\\s*'+d+'\\.?'+m+'\\.'+y+'\\s*г?\\.?[, ]','i');
 const idx=l.findIndex(x=>valid.test(x)); if(idx<0)return null;
 const rest=l.slice(idx+1);const relevant=rest.slice(0,rest.findIndex(x=>/^(Услуги СПА|Доп\.услуги)/i.test(x))<0?rest.length:rest.findIndex(x=>/^(Услуги СПА|Доп\.услуги)/i.test(x)));
 const lift=relevant.find(x=>/^Услуги канатных дорог/i.test(x));const t=relevant.join(' ');
 if(!lift || (!closure.test(t)&&(!/работают/i.test(l[idx])||!time.test(lift)||!relevant.some(x=>/трасса\s*№/i.test(x)))))return null;
 return {date:current,text:relevant.join('\n').slice(0,1800)+'\nЧасы местные; уточняйте перед поездкой.',source:sources.sv.url};
}
// Telegram widget HTML: accept only posts with an actual machine timestamp and same-channel post ID.
// Only safety-negative announcements are automatically promoted; positive/general text may be a plan.
export function parseTelegram(html,src,now){
 const blocks=html.split(/<div\b[^>]*class=["'][^"']*tgme_widget_message_wrap[^"']*["'][^>]*>/i).slice(1);
 const current=day(now,src.zone);
 const candidates=[];
 for(const raw of blocks){const id=raw.match(/data-post=["']([^"']+)["']/i)?.[1];const stamp=raw.match(/<time\b[^>]*datetime=["']([^"']+)["']/i)?.[1];if(!id||!id.startsWith(src.channel+'/')||!/^\d+$/.test(id.split('/')[1])||!stamp||!/^\d{4}-\d\d-\d\dT/.test(stamp))continue;
 const date=new Date(stamp);if(!Number.isFinite(date.valueOf())||date>now||day(date,src.zone)!==current)continue;
 const m=raw.match(/class=["'][^"']*tgme_widget_message_text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);if(!m)continue;const text=lines(m[1]).join(' ');if(!/сегодня|текущ|до потепления/iu.test(text)||!closure.test(text))continue;
 candidates.push({date:current,stamp:date.toISOString(),text:'Оператор сообщил об ограничении: '+text.slice(0,900)+'\nВозобновление работы не подтверждено; проверьте источник.',source:'https://t.me/'+id});
 }
 return candidates.sort((a,b)=>b.stamp.localeCompare(a.stamp))[0]??null;
}
export function validCatalog(c){return c&&Array.isArray(c.resorts)&&Array.isArray(c.rentals)&&c.resorts.length===baseline.resorts.length&&c.rentals.length===baseline.rentals.length&&baseline.resorts.every(r=>c.resorts.some(x=>x.id===r.id&&typeof x.name==='string'))}
// Hash human-readable text, never raw page headers, scripts, styles, or telemetry.
// This is a review signal only; incidental page copy changes may also trigger it.
async function fingerprint(body,src){
 let text;
 if(src.url.startsWith('https://t.me/s/')){
   const posts=body.split(/<div\b[^>]*class=["'][^"']*tgme_widget_message_wrap[^"']*["'][^>]*>/i).slice(1);
   text=posts.map(raw=>{
     const id=raw.match(/data-post=["']([^"']+)["']/i)?.[1];
     const m=raw.match(/class=["'][^"']*tgme_widget_message_text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
     return id&&m?id+' '+lines(m[1]).join(' '):'';
   }).filter(Boolean).join('\n')||lines(body).join(' ');
 }else text=lines(body.replace(/<(nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,'')).join(' ');
 text=text.replace(/\b[\d,.]+[kKмМ]?\s+(views?|просмотр[а-яё]*)\b/giu,'').replace(/\s+/g,' ').trim();
 if(text.length<20)throw Error('empty source content');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function refresh(prior=baseline,{now=new Date(),fetcher=fetch}={}){
 const c=structuredClone(validCatalog(prior)?prior:baseline);c.schemaVersion=1;c.generatedAt=now.toISOString();c.sourceChecks??={};
 for(const r of c.resorts){
 const s=sources[r.id];if(!s)continue; const past=c.sourceChecks[r.id]??{};
 const check={source:s.url,checkedAt:now.toISOString(),state:'unconfirmed',fingerprint:past.fingerprint,needsReview:past.needsReview};
 const manual=s.adapter==='review'||s.adapter==='undated';
 const markReview=()=>{check.state=check.needsReview?'changed-needs-review':'review-only';check.reason=s.adapter==='undated'?'Интерактивная карта не содержит проверенной даты.':'Нет проверенного машиночитаемого формата. Последние подтверждённые данные сохранены.';};
 try{
 const h={Accept:'text/html'};if(past.etag)h['If-None-Match']=past.etag;if(past.lastModified)h['If-Modified-Since']=past.lastModified;
 const resp=await fetcher(s.url,{headers:h,redirect:'error',signal:AbortSignal.timeout(9000)});
 if(resp.status===304){check.state='unchanged';check.etag=past.etag;check.lastModified=past.lastModified;if(manual)markReview();}
 else if(resp.ok){const body=await resp.text();if(body.length>2_000_000)throw Error('response too large');check.etag=resp.headers.get('etag')||undefined;check.lastModified=resp.headers.get('last-modified')||undefined;if(manual){check.fingerprint=await fingerprint(body,s);check.needsReview=Boolean(past.needsReview||past.fingerprint&&past.fingerprint!==check.fingerprint);markReview();}
 let updated=s.adapter==='sv'?parseSv(body,now):s.adapter==='telegram'?parseTelegram(body,s,now):null;
 if(updated&&(!r.status||updated.date>=r.status.date)){
 // Never overwrite a same-day safety closure with a potentially older web bulletin.
 if(r.status?.date===updated.date&&closure.test(r.status.text)&&!closure.test(updated.text)){check.state='review-only';}
 else{r.status={date:updated.date,text:updated.text,source:updated.source};check.state='verified';}
 }
 }else{check.state='http-'+resp.status}
 }catch(e){check.state='fetch-failed'}
 c.sourceChecks[r.id]=check;
 }
 return c;
}
export {baseline};

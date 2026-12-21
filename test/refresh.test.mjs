import test from 'node:test';
import assert from 'node:assert/strict';
import {day,parseSv,parseTelegram,sources,baseline,refresh,validCatalog} from '../refresh.mjs';
const now=new Date('2026-12-21T08:00:00Z');
const bulletin=(d='21.12.2026')=>`<div>Сегодня, 21.12.2026г., ERROR</div><div class="content-body "><p>Актуальная информация</p><div>Сегодня, ${d}г., на территории курорта работают:</div><div>Услуги канатных дорог: 14:00-20:00</div><div>Синяя трасса № "1"</div><div>Красная трасса № "3"</div><div>Услуги СПА - комплекса:</div></section>`;
const telegram=(stamp='2026-12-21T01:00:00+00:00',text='Сегодня мороз ниже -25, не запускаем подъёмники до потепления.',id='gubaha_sport/123')=>`<div class="tgme_widget_message_wrap"><div data-post="${id}"><div class="tgme_widget_message_text">${text}</div><time datetime="${stamp}"></time></div></div>`;
test('strict date and real bulletin',()=>{assert.match(parseSv(bulletin(),now).text,/Красная/);assert.notEqual(parseSv(bulletin('2112.2026'),now),null);assert.equal(parseSv(bulletin('20.12.2026'),now),null);assert.equal(parseSv(bulletin('211.2026'),now),null);assert.equal(parseSv('<div class="content-body ">error</section>',now),null)});
test('negative current post, not undated, future, stale, wrong channel or opening plan',()=>{assert.match(parseTelegram(telegram(),sources.gub,now).text,/Возобновление/);assert.equal(parseTelegram(telegram('2026-12-20T01:00:00Z'),sources.gub,now),null);assert.equal(parseTelegram(telegram('2026-12-21T12:00:00Z'),sources.gub,now),null);assert.equal(parseTelegram(telegram('2026-12-21T07:00:00Z','Сегодня планируем открыть три трассы.'),sources.gub,now),null);assert.equal(parseTelegram(telegram('2026-12-21T07:00:00Z',undefined,'bad/123'),sources.gub,now),null)});
test('timezone date is resort-local',()=>assert.equal(day(new Date('2026-12-20T20:01:00Z'),'Asia/Yekaterinburg'),'2026-12-21'));
test('failures preserve catalog; only verified source advances',async()=>{const c=await refresh(baseline,{now,fetcher:async url=>url===sources.sv.url?new Response(bulletin(),{headers:{etag:'a'}}):new Response('blocked',{status:403})});assert.equal(c.resorts.length,10);assert.ok(validCatalog(c));assert.match(c.resorts.find(r=>r.id==='sv').status.text,/Красная/);assert.deepEqual(c.resorts.find(r=>r.id==='gub').status,baseline.resorts.find(r=>r.id==='gub').status);assert.equal(c.sourceChecks.gub.state,'http-403');assert.deepEqual(c.rentals,baseline.rentals);const stale=await refresh(c,{now:new Date('2026-12-22T08:00:00Z'),fetcher:async()=>new Response('blocked',{status:403})});assert.equal(stale.resorts.find(r=>r.id==='sv').status.date,'2026-12-21')});
test('read-only Worker GET and deny writes',async()=>{const {default:w}=await import('../worker.mjs');const env={CATALOG:{get:async()=>null}};assert.equal((await w.fetch(new Request('https://localhost/catalog.json',{method:'POST'}),env)).status,405);assert.equal((await w.fetch(new Request('https://localhost/no'),env)).status,404);assert.ok(validCatalog(await (await w.fetch(new Request('https://localhost/catalog.json'),env)).json()))});
test('all ten sources checked; changed page only queues review, including Nechkino',async()=>{
 const requested=[];
 const response=(html)=>new Response(html,{headers:{etag:'stable'}});
 const fetcher=async url=>{requested.push(url);return response('<main>Официальная информация комплекса. Открыты все трассы.</main>')};
 const first=await refresh(baseline,{now,fetcher});
 assert.equal(requested.length,10);
 for(const id of ['nec','abz','med','yan','mrat','che']){
  assert.equal(first.sourceChecks[id].state,'review-only');
  assert.match(first.sourceChecks[id].fingerprint,/^[a-f0-9]{64}$/);
  assert.deepEqual(first.resorts.find(r=>r.id===id).status,baseline.resorts.find(r=>r.id===id).status);
 }
 const changed=await refresh(first,{now,fetcher:async()=>response('<main>Официальная информация комплекса. Канатные дороги закрыты.</main>')});
 assert.equal(changed.sourceChecks.nec.state,'changed-needs-review');
 assert.deepEqual(changed.resorts.find(r=>r.id==='nec').status,baseline.resorts.find(r=>r.id==='nec').status);
 const later=await refresh(changed,{now,fetcher:async()=>new Response(null,{status:304})});
 assert.equal(later.sourceChecks.nec.state,'changed-needs-review');
 assert.equal(later.sourceChecks.nec.fingerprint,changed.sourceChecks.nec.fingerprint);
});

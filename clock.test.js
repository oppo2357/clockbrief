import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftTool,agenda} from './shift.js';
import {purchase,seller,usdc,url,network} from './pay.js';
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts';
const input={zone:'Asia/Tokyo',startHour:9,endHour:18};
const asOf='2026-12-21T00:00:00Z';
const event={date:'2026-12-21',time:'16:00',title:'Notice'};
const brief={data:{asOf,events:[event]}};
const account=privateKeyToAccount(generatePrivateKey());
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64');
function challenge(change={}){
  const a={network,scheme:'exact',asset:usdc,payTo:seller,amount:'10000',maxTimeoutSeconds:300,extra:{name:'USD Coin',version:'2'},...change};
  return new Response('',{status:402,headers:{'payment-required':encode({x402Version:2,resource:{url},accepts:[a]})}});
}
test('real SDK: one authorization for concurrent time zones',async()=>{
  let calls=0;
  const request=async (path,opts)=>{
    assert.equal(path,url);assert.equal(opts.redirect,'error');
    if(++calls===1)return challenge();
    const payload=JSON.parse(Buffer.from(new Headers(opts.headers).get('payment-signature'),'base64'));
    assert.equal(payload.payload.authorization.value,'10000');
    assert.equal(payload.payload.authorization.to.toLowerCase(),seller);
    return Response.json(brief,{headers:{'payment-response':encode({success:true,network,transaction:'0x'+'a'.repeat(64)})}});
  };
  const t=shiftTool(()=>purchase(account,request));
  const [a,b]=await Promise.all([t.execute(input),t.execute({...input,zone:'America/New_York'})]);
  assert.equal(calls,2);assert.equal(a.entries[0].dayChanged,true);assert.equal(b.entries[0].shift,'on shift');
  assert.equal(a.entries[0].shift,'handoff');assert.equal(a.calendar,b.calendar);
});
for(const change of [{payTo:account.address},{asset:account.address},{scheme:'upto'},{network:'eip155:1'},{amount:'10001'},{maxTimeoutSeconds:500},{extra:{name:'Other'}}]){
  test('reject '+Object.keys(change)[0]+' before signature',async()=>{
    let signed=false;
    await assert.rejects(purchase({address:account.address,signTypedData:()=>{signed=true}},async()=>challenge(change)),/Refused/);
    assert.equal(signed,false);
  });
}
test('bad input cannot trigger charge, failed attempt stays latched',async()=>{
  let n=0;const t=shiftTool(()=>{n++;throw Error('timeout')});
  await assert.rejects(t.execute({...input,zone:'Bad/place'}));assert.equal(n,0);
  for(let i=0;i<2;i++)await assert.rejects(t.execute(input),/timeout/);
  assert.equal(n,1);
});
test('DST gap, fold, unknown time, deduplication, UTF8 and calendar escaping',()=>{
  const e={...event,title:'東京'.repeat(45)+'\r\nBEGIN:VALARM,;test'};
  const a=agenda({data:{asOf,events:[e,e,{...event,date:'2026-03-08',time:'02:30'},{...event,date:'2026-11-01',time:'01:30'},{...event,time:null}]}},input);
  assert.equal(a.entries.length,1);assert.equal(a.review.length,3);
  assert(!a.calendar.includes('\nBEGIN:VALARM'));
  assert(a.calendar.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
  assert(a.calendar.includes('DTSTART:20261221T210000Z'));
});

import {coverage} from './coverage.js';
test('simultaneous releases share a staffed window, later gap flagged',async()=>{
  let calls=0;
  const load=async()=>{calls++;return {brief:{data:{asOf:'2026-12-21T14:04:38Z',
    events:['A','B','C'].map(title=>({date:'2026-12-23',time:title==='C'?'18:00':'08:30',title}))}}}};
  const desks=['Asia/Tokyo','Europe/London'].map(zone=>({zone,startHour:9,endHour:18}));
  const {windows}=await coverage(load,desks);
  assert.equal(calls,1);
  assert.equal(windows[0].coverage,'Europe/London');
  assert.equal(windows[0].simultaneous,true);
  assert.equal(windows[1].coverage,'UNSTAFFED');
  assert.equal(shiftTool(load).needsApproval,true);
});

test('invalid second desk cannot start a purchase for the first',async()=>{
  let calls=0;
  const load=async()=>{calls++;return {brief,transaction:'offline'}};
  await assert.rejects(coverage(load,[input,{...input,zone:'Mars/Olympus'}]),/IANA/);
  assert.equal(calls,0);
});

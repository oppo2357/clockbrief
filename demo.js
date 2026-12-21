import {coverage} from './coverage.js';
import {purchase} from './pay.js';
import {privateKeyToAccount} from 'viem/accounts';
import {writeFile} from 'node:fs/promises';
const live=process.argv.includes('--pay-0.01');
async function load(){
  if(!live) return {transaction:'offline',brief:{data:{asOf:'2026-12-21T00:00:00Z',events:[
    {date:'2026-12-21',time:'16:00',title:'Example: research deadline',category:'Demo'},
    {date:'2026-12-22',time:'TBD',title:'Example: release date pending',category:'Demo'}]}}};
  const key=process.env.CLOCKBRIEF_KEY;
  if(!/^0x[0-9a-f]{64}$/i.test(key??''))throw Error('Set CLOCKBRIEF_KEY using a dedicated low-balance Base wallet.');
  const result=await purchase(privateKeyToAccount(key));
  console.log('Settlement:',result.transaction);
  return result;
}
try{
  const desks=[...new Set((process.env.TZ_TARGET||'Asia/Tokyo,Europe/London,America/New_York').split(',').map(z=>z.trim()))]
    .map(zone=>({zone,startHour:9,endHour:18}));
  const {calendar,entries,review,asOf,zone,windows}=await coverage(load,desks);
  console.log('Coverage across',desks.map(d=>d.zone).join(', '),'09:00-18:00 local');
  console.table(windows);
  console.log('Blockchain IQ |',live?'live':'simulation',asOf,zone);
  console.table(entries);console.table(review);
  if(entries.length)await writeFile(live?'brief.ics':'sample.ics',calendar);
}catch(e){console.error('Stopped. Check zones and wallet settings. If live, verify settlement before retrying.',e.name);process.exitCode=1;}

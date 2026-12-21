import {shiftTool,inputSchema} from './shift.js';

// One snapshot, multiple desks. Only the host sets the list of work windows.
export async function coverage(load, desks) {
  if (!desks.length) throw Error('At least one desk required');
  // Validate the entire batch before any asynchronous call can start a purchase.
  const validated = Array.from(desks, desk => inputSchema.parse(desk));
  const tool = shiftTool(load);
  const reports = await Promise.all(validated.map((desk,i) =>
    tool.execute(desk,{toolCallId:String(i),messages:[]})));
  const primary = reports[0];
  const slots = new Map();
  for (const [i,event] of primary.entries.entries()) {
    const key = event.local;
    if (!slots.has(key)) slots.set(key,{
      at:key,events:[],available:reports.filter(r=>r.entries[i].shift==='on shift').map(r=>r.zone)
    });
    slots.get(key).events.push(event.title);
  }
  return {...primary,windows:[...slots.values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))
    .map(w=>({at:w.at,events:w.events.join(' / '),coverage:w.available.join(', ')||'UNSTAFFED',
      simultaneous:w.events.length>1}))};
}

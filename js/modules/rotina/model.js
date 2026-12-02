import {addDays,diff,parse,today,uid} from '../../core/utils.js';
import {validDay} from '../ganhos/model.js';

export const areas={uni:'Universidade',con:'Concurso',work:'Trabalho',life:'Vida pessoal'};
export const kinds={lesson:'Aulas',study:'Estudos',exam:'Provas',rev:'Revisões',task:'Atividades',work:'MeuGuru',correction:'Correções',finance:'Ganhos e recebimentos',
  'personal-finance':'Finanças pessoais',workout:'Treinos',habit:'Hábitos',manual:'Compromissos',planned:'Planejamento',session:'Sessões',mock:'Simulados'};
export const repeats={none:'Sem recorrência',daily:'Diária',weekly:'Semanal',fortnight:'Quinzenal',monthly:'Mensal',custom:'Dias da semana'};
export const emptyRoutine=()=>({windows:[],events:[],overrides:[],blocks:[],filters:Object.keys(kinds),order:Object.keys(areas),margin:10});
const cleanId=value=>typeof value==='string'&&/^[a-z0-9_-]{1,128}$/i.test(value);
const str=value=>typeof value==='string';
const clock=value=>str(value)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const range=(start,end)=>clock(start)&&clock(end)&&start<end;
const days=value=>Array.isArray(value)&&value.every(day=>Number.isInteger(day)&&day>=0&&day<7);
const color=value=>str(value)&&/^#[0-9a-f]{6}$/i.test(value);
const check=(value,hint='Confira os registros da rotina.')=>{if(!value)throw new Error(hint);};
export const minute=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
export const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const localClock=()=>new Date().toTimeString().slice(0,5);
export const periodFor=value=>!value?'':value<'12:00'?'manha':value<'18:00'?'tarde':'noite';
export const statuses=['Pendente','Concluído','Cancelado'];
export function validateRoutine(data){
  const list=(key,validator)=>{
    const value=data[key];
    check(Array.isArray(value)&&value.every(item=>item&&cleanId(item.id)&&validator(item))&&new Set(value.map(item=>item.id)).size===value.length);
  };
  check(data&&typeof data==='object');
  list('windows',item=>days([item.day])&&range(item.start,item.end)&&[...Object.keys(areas),'rest','all'].includes(item.area)&&str(item.label));
  const validEvent=item=>str(item.title)&&!!item.title.trim()&&Object.hasOwn(areas,item.area)&&validDay(item.date)&&
    ((!item.start&&!item.end)||range(item.start,item.end))&&str(item.location)&&str(item.notes)&&color(item.color)&&
    Object.hasOwn(repeats,item.repeat)&&days(item.days)&&(!item.until||validDay(item.until)&&item.until>=item.date)&&
    ['Normal','Alta','Baixa'].includes(item.priority)&&statuses.includes(item.status)&&str(item.reminder);
  list('events',validEvent);
  const ids=new Set(data.events.map(item=>item.id));
  list('overrides',item=>ids.has(item.series)&&validDay(item.original)&&(item.cancelled===true||validEvent(item)));
  check(new Set(data.overrides.map(item=>item.series+':'+item.original)).size===data.overrides.length);
  list('blocks',item=>str(item.title)&&Object.hasOwn(areas,item.area)&&validDay(item.date)&&range(item.start,item.end)&&
    typeof item.locked==='boolean'&&statuses.includes(item.status)&&str(item.source)&&str(item.subject)&&str(item.topic)&&str(item.notes)&&
    (!item.due||validDay(item.due))&&(!item.deadline||clock(item.deadline)));
  check(Array.isArray(data.filters)&&data.filters.every(item=>Object.hasOwn(kinds,item)));
  check(Array.isArray(data.order)&&data.order.length===4&&new Set(data.order).size===4&&data.order.every(item=>Object.hasOwn(areas,item)));
  check(Number.isInteger(data.margin)&&data.margin>=0&&data.margin<=120);
  return data;
}

export function repeatsOn(item,date){
  if(date<item.date||(item.until&&date>item.until))return false;
  const offset=diff(date,item.date);
  switch(item.repeat){
    case 'daily':return true;
    case 'weekly':return offset%7===0;
    case 'fortnight':return offset%14===0;
    case 'monthly':return date.slice(8)===item.date.slice(8);
    case 'custom':return item.days.includes(parse(date).getDay());
    default:return offset===0;
  }
}
export function routineEvents(routine,from,to){
  const output=[];
  const normalize=(item,original,series)=>({...item,id:series+'-'+original,kind:'manual',series,original,time:item.start,finish:item.end,
    period:periodFor(item.start),done:item.status==='Concluído',detail:[item.location,item.notes,item.reminder].filter(Boolean).join(' · ')});
  for(const item of routine.events){
    if(item.status==='Cancelado')continue;
    const changes=new Map(routine.overrides.filter(change=>change.series===item.id).map(change=>[change.original,change]));
    for(let date=from>item.date?from:item.date;date<=to;date=addDays(date,1)){
      if(!changes.has(date)&&repeatsOn(item,date))output.push(normalize({...item,date},date,item.id));
    }
    for(const change of changes.values()){
      if(!change.cancelled&&change.status!=='Cancelado'&&change.date>=from&&change.date<=to)output.push(normalize(change,change.original,item.id));
    }
  }
  for(const item of routine.blocks.filter(item=>item.date>=from&&item.date<=to&&item.status!=='Cancelado')){
    output.push({...item,kind:'planned',time:item.start,finish:item.end,period:periodFor(item.start),done:item.status==='Concluído',detail:item.notes});
  }
  return output;
}

const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
export function subtract(open,busy){
  return busy.reduce((segments,block)=>segments.flatMap(segment=>{
    if(!overlap(segment,block))return [segment];
    return [segment.start<block.start?{start:segment.start,end:block.start}:null,
      block.end<segment.end?{start:block.end,end:segment.end}:null].filter(Boolean);
  }),open);
}

export function conflicts(events){
  const records=events.filter(item=>item.time&&item.finish);
  const result=new Set();
  records.forEach((item,index)=>records.slice(index+1).forEach(other=>{
    if(item.date===other.date&&overlap({start:item.time,end:item.finish},{start:other.time,end:other.finish})){result.add(item.id);result.add(other.id);}
  }));
  return result;
}

export function planRoutine(routine,candidates,events,start,end,{now=today(),clock=localClock(),goals={}}={}){
  check(validDay(start)&&validDay(end)&&start<=end&&diff(end,start)<=90,'Escolha um período de até 91 dias.');
  const occupied=new Map();
  const load=new Map();
  const dayWindows=new Map();
  for(let date=start;date<=end;date=addDays(date,1)){
    if(date<now)continue;
    const windows=routine.windows.filter(item=>item.day===parse(date).getDay());
    dayWindows.set(date,windows);
    const unavailable=events.filter(item=>item.date===date&&item.time&&item.finish)
      .map(item=>({start:minute(item.time),end:minute(item.finish)}));
    unavailable.push(...windows.filter(item=>item.area==='rest').map(item=>({start:minute(item.start),end:minute(item.end)})));
    if(date===now)unavailable.push({start:0,end:minute(clock)});
    occupied.set(date,unavailable);
  }
  const seen=new Set(events.filter(item=>item.source).map(item=>item.source));
  for(const event of events.filter(item=>item.kind==='planned'&&item.time&&item.finish)){
    const key=event.date+':'+event.area;
    load.set(key,(load.get(key)||0)+minute(event.finish)-minute(event.time));
  }
  const queue=[...new Map(candidates.filter(item=>!seen.has(item.id)).map(item=>[item.id,item])).values()]
    .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||(a.deadline||'24:00').localeCompare(b.deadline||'24:00')||
      (b.priority||0)-(a.priority||0)||routine.order.indexOf(a.area)-routine.order.indexOf(b.area));
  const suggestions=[],waiting=[];
  for(const item of queue){
    let block;
    for(const [date,windows] of dayWindows){
      if(item.from&&date<item.from||item.due&&date>item.due&&item.due>=now)continue;
      const key=date+':'+item.area;
      if(goals[item.area]&&(load.get(key)||0)+item.duration>goals[item.area])continue;
      const windowsForArea=windows.filter(window=>window.area===item.area||window.area==='all')
        .map(window=>({start:minute(window.start),end:minute(window.end)}));
      const choices=subtract(windowsForArea,occupied.get(date)).sort((a,b)=>
        Number(periodFor(time(b.start))===item.period)-Number(periodFor(time(a.start))===item.period)||a.start-b.start);
      const slot=choices.find(window=>window.end-window.start>=item.duration+routine.margin&&
        !(item.due===date&&item.deadline&&window.start+item.duration>minute(item.deadline)));
      if(!slot)continue;
      const finish=slot.start+item.duration;
      occupied.get(date).push({start:slot.start,end:finish+routine.margin});
      load.set(key,(load.get(key)||0)+item.duration);
      block={id:uid(),source:item.id,title:item.title,area:item.area,date,start:time(slot.start),end:time(finish),
        subject:item.subject||'',topic:item.topic||'',due:item.due||'',deadline:item.deadline||'',notes:item.reason||'',locked:false,status:'Pendente'};
      break;
    }
    if(block)suggestions.push(block);else waiting.push(item);
  }
  return {suggestions,waiting};
}

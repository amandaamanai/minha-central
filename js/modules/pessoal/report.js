import { addDays, today } from '../../core/utils.js';
import { money } from '../meuguru/model.js';
import { sum } from '../ganhos/model.js';
import { between } from '../ganhos/report.js';
import { assets, atMonth, budgetAt, debtPosition, debtSchedule, endMonth, firstInvoice, invoices, occurrences, reminder, reserved, settled } from './model.js';

const current = item => item.status!=='cancelled';
const startMonth=day=>day.slice(0,7)+'-01';
export function outlays(p,start,end){
  const expenses=p.entries.filter(item=>item.kind==='expense'&&current(item)&&between(item.date,start,end));
  const parts=invoices(p).filter(item=>between(item.month+'-01',startMonth(start),startMonth(end))).flatMap(invoice=>
    invoice.items.map(item=>({...item,date:invoice.month+'-01',due:invoice.due,kind:'credit'})));
  return [...expenses,...parts];
}

export function obligations(p,end,now=today()){
  const anchors=[now,...p.rules.flatMap(rule=>rule.versions.map(version=>version.effective))].sort();
  const start=anchors[0];
  const rows=p.entries.filter(item=>['income','expense'].includes(item.kind)&&!settled(item)&&current(item)&&item.due<=end);
  const recurrences=occurrences(p,start,end).map(item=>{
    const card=p.cards.find(value=>value.id===item.card);
    if(!card)return item;
    return {...item,due:atMonth(firstInvoice(card,item.due),card.due),title:'Assinatura · '+item.title};
  }).filter(item=>item.due<=end);
  const bills=invoices(p).filter(item=>item.pending>0&&item.due<=end)
    .map(item=>({id:item.id,due:item.due,title:'Fatura · '+p.cards.find(card=>card.id===item.card).name,cents:item.pending,kind:'invoice',status:'pending'}));
  const debts=p.debts.flatMap(item=>debtSchedule(p,item,end).map((line,index)=>({...line,id:item.id+'|'+index,title:'Parcela · '+item.name,kind:'debt',status:'pending'})));
  return [...rows,...recurrences,...bills,...debts].sort((a,b)=>a.due.localeCompare(b.due));
}

export function projection(p,end,now=today()){
  let amount=assets(p,now)-reserved(p,now);
  const startsNegative=amount<0;
  const timeline=new Map();
  for(const item of obligations(p,end,now)){
    if(item.kind==='income'&&item.status!=='confirmed')continue;
    const date=item.due<now?now:item.due;
    timeline.set(date,(timeline.get(date)||0)+(item.kind==='income'?item.cents:-item.cents));
  }
  const points=[...timeline.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,delta])=>({date,delta,amount:amount+=delta}));
  return {amount,points,warning:startsNegative?now:points.find(item=>item.amount<0)?.date||''};
}

export function overview(p,start,end,now=today()){
  const month=now.slice(0,7);
  const cash=p.entries.filter(item=>settled(item)&&between(item.paid,start,end));
  const spending=outlays(p,start,end);
  const budget=budgetAt(p,month);
  const committed=outlays(p,month+'-01',endMonth(month));
  const historyStart=addDays(month+'-01',-62);
  const recurring=occurrences(p,historyStart,endMonth(month)).filter(item=>{
    if(item.kind!=='expense')return false;
    const card=p.cards.find(value=>value.id===item.card);
    return card ? firstInvoice(card,item.due)===month : item.due.startsWith(month);
  });
  const used=Math.max(0,sum(committed));
  const projectedBudget=used+sum(recurring);
  const free=assets(p,now)-reserved(p,now);
  return {assets:assets(p,now),free, income:sum(cash.filter(item=>item.kind==='income')),
    spending:sum(spending), cashOut:sum(cash.filter(item=>['expense','invoice','debt'].includes(item.kind))),
    bills:sum(p.entries.filter(item=>item.kind==='expense'&&!settled(item)&&current(item)))+sum(recurring),
    invoices:sum(invoices(p),item=>item.pending), debts:sum(p.debts,item=>debtPosition(p,item).pending),
    reserved:reserved(p,now), project:projection(p,endMonth(month),now), budget,used,projectedBudget,
    spendingByCategory:[...spending.reduce((map,item)=>map.set(item.category,(map.get(item.category)||0)+item.cents),new Map())],
    upcoming:obligations(p,addDays(now,30),now).filter(item=>item.kind!=='income'||item.status==='confirmed'),
    reminders:obligations(p,addDays(now,30),now).filter(item=>item.kind!=='income'&&reminder(item.due,now,p.prefs.reminders)),
    recent:cash.slice().sort((a,b)=>b.paid.localeCompare(a.paid)).slice(0,5)};
}

export function personalEvents(p,now=today(),end=addDays(now,180),start=addDays(now,-90)){
  if(!p.prefs.agenda)return [];
  return calendarRows(p,start,end,now).filter(item=>item.status!=='planned'||item.kind!=='income').map(item=>({
    id:'personal-'+item.id,date:item.due,title:item.title,area:'personal-finance',kind:'personal-finance',detail:money(item.cents)+' · '+stateLabel(item,now),
    done:settled(item),financial:'personal'
  }));
}
export const stateLabel=(item,now=today())=>item.status==='cancelled'?'Cancelada':settled(item)?(item.kind==='income'?'Recebida':item.kind==='expense'?'Paga':'Realizada'):
  item.due<now?'Atrasada':({confirmed:'Confirmada',planned:'Prevista',pending:'Pendente'}[item.status]||'Pendente');
export function calendarRows(p,start,end,now=today()){
  return [...obligations(p,end,now),...p.entries.filter(settled).map(item=>({...item,due:item.paid}))]
    .filter(item=>between(item.due,start,end)).sort((a,b)=>a.due.localeCompare(b.due));
}
export function searchEntries(p,filters){
  const normalize=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  return p.entries.filter(item=>(!filters.query||normalize(item.title).includes(normalize(filters.query)))
    &&(!filters.category||item.category===filters.category)&&(!filters.method||item.method===filters.method)
    &&(!filters.status||stateLabel(item)===filters.status)&&(!filters.start||item.date>=filters.start)
    &&(!filters.end||item.date<=filters.end)&&(!filters.account||item.account===filters.account||item.destination===filters.account)
    && Math.abs(item.cents)>=(filters.min||0)&&Math.abs(item.cents)<=(filters.max??Infinity));
}
export const amountCSV=cents=>(cents/100).toFixed(2).replace('.',',');
export function csvRows(headers,rows) {
  const cell=value=>{
    const text=String(value??'');
    return '"'+(/^[\s]*[=+\-@\t\r\n]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+[headers,...rows].map(row=>row.map(cell).join(';')).join('\r\n');
}

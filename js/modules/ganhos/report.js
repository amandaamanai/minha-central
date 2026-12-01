import { addDays, parse } from '../../core/utils.js';
import { localTime, money } from '../meuguru/model.js';
import { activityBalance, confirmedReceiptEntries, goalPeriod, goalKinds, monday, sum, withdrawalBalance, reconciledRelease } from './model.js';

export const types={delivery:'Entrega',forecast:'Liberação prevista',release:'Liberação confirmada',withdrawal:'Saque solicitado',receipt:'Recebimento confirmado',pending:'Pendência',divergence:'Divergência',resolve:'Divergência resolvida',cancel:'Cancelamento','reverse-receipt':'Estorno de recebimento','reverse-release':'Estorno de liberação',adjustment:'Ajuste de previsão'};
export const between = (date,start,end) => date.slice(0,10)>=start && date.slice(0,10)<=end;
const month = value => value.slice(0,7);

export function totals(work, f, start, end, now=localTime()) {
  const delivered=work.activities.filter(item=>item.status==='done' && between(item.delivered,start,end));
  const produced=sum(delivered);
  const received=sum(confirmedReceiptEntries(f).filter(item=>between(item.date,start,end)));
  const excess=f.receipts.filter(item=>!item.reversedAt&&item.cents>item.applied);
  const current={forecast:0,waiting:0,reached:0,available:0,pending:0,divergent:excess.length,excess:sum(excess,item=>item.cents-item.applied)};
  for (const activity of work.activities) {
    if (activity.status!=='done') { if(!activity.archived) current.forecast+=activity.cents; continue; }
    const balance=activityBalance(f,activity,now);
    if (!balance.release) current[activity.release<=now?'reached':'waiting']+=activity.cents;
    current.available+=balance.available;
    current.pending+=balance.pending;
    if (balance.divergent || (balance.release && balance.release.cents!==activity.cents)) current.divergent++;
    if (balance.release && balance.release.cents !== activity.cents) {
      current.excess+=Math.abs(balance.release.cents-activity.cents);
    }
  }
  return {...current,produced,received,count:delivered.length,average:delivered.length ? Math.round(produced/delivered.length) : 0};
}

export function ledger(work,f,now=localTime()) {
  const activity = id => work.activities.find(item=>item.id===id);
  const withdrawal = id => f.withdrawals.find(item=>item.id===id);
  const receipt = id => f.receipts.find(item=>item.id===id);
  const row = (type,id,at,cents,ids=[],status='',notes='') => ({
    type,id,at,date:at.slice(0,10),cents,ids,
    code:ids.map(id=>activity(id)?.code || '').filter(Boolean).join(', '),
    title:ids.map(id=>activity(id)?.title || '').filter(Boolean).join(' · '),status,notes
  });
  const records=[];
  for (const item of work.activities.filter(item=>item.status==='done')) {
    const balance=activityBalance(f,item,now);
    records.push(row('delivery',item.id,item.delivered,item.cents,[item.id],balance.status));
    if (!balance.release) {
      records.push(row('forecast',item.id,item.release,item.cents,[item.id],balance.status));
      if (item.release<=now || balance.divergent) records.push(row('pending',item.id,item.release,item.cents,[item.id],balance.status));
    } else if (balance.divergent) {
      records.push(row('pending',item.id,item.release,balance.available+balance.pending,[item.id],'Em divergência'));
    }
  }
  const previousDeliveries = work.history.filter(item=>item.action.endsWith('→ Finalizado') && /^\d{4}-\d{2}-\d{2}T/.test(item.details) && activity(item.activityId)?.delivered!==item.details);
  for (const item of previousDeliveries) records.push(row('delivery',item.id,item.details,0,[item.activityId],'Entrega reaberta','Registro histórico da entrega.'));
  for (const item of f.releases) records.push(row('release',item.id,item.at,item.cents,[item.activityId],item.reversedAt?'Estornada':item.cents!==item.originalCents?'Em divergência':'Confirmada',item.reason));
  for (const item of f.withdrawals) {
    const balance=withdrawalBalance(f,item), ids=item.allocations.map(line=>line.activityId);
    records.push(row('withdrawal',item.id,item.at,item.cents,ids,item.cancelledAt?'Cancelado em parte ou integralmente':balance.pending?'Pendente':'Recebido',item.destination));
    if (balance.pending) records.push({ ...row('pending',item.id,item.expected,balance.pending,ids,item.expected<now.slice(0,10)?'Recebimento em atraso':'Recebimento previsto'), expectedReceipt:true });
  }
  for (const item of f.receipts) {
    records.push(row('receipt',item.id,item.at,item.cents,withdrawal(item.withdrawalId).allocations.map(line=>line.activityId),item.reversedAt?'Estornado':item.cents>item.applied?'Em divergência':'Confirmado',
      [item.destination,item.cents>item.applied?'Diferença em conferência: '+money(item.cents-item.applied):'',item.notes].filter(Boolean).join(' · ')));
  }
  for (const item of f.adjustments) {
    const parent=item.type==='cancel'?withdrawal(item.reference):item.type==='reverse-receipt'?withdrawal(receipt(item.reference).withdrawalId):null;
    const ids=parent?parent.allocations.map(line=>line.activityId):[item.reference];
    records.push(row(item.type==='forecast'?'adjustment':item.type,item.id,item.at,item.cents||0,ids,'Registrado',item.reason+(item.previous?' · '+item.previous+' → '+item.next:'')));
  }
  return records.sort((a,b)=>b.at.localeCompare(a.at));
}

export function queryLedger(rows,filters) {
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  return rows.filter(row=>(!filters.start||row.date>=filters.start)&&(!filters.end||row.date<=filters.end)
    &&(!filters.type||row.type===filters.type)&&(!filters.status||row.status===filters.status)
    &&[row.code,row.title].some(value=>normalize(value).includes(normalize(filters.query||'')))
    &&row.cents>=(filters.min??0)&&row.cents<=(filters.max??Infinity));
}

export function goalProgress(work,f,record,date,today,kind) {
  const [start,end]=goalPeriod(kind,date);
  const result=totals(work,f,start,end);
  const target=record?.[kind]||0;
  const actual=kind==='receipt'?result.received:result.produced;
  const remaining=Math.max(0,target-actual);
  const weekdays=record?.weekdays||f.preferences.weekdays;
  let available=0,used=0;
  for (let day=start;day<=end;day=addDays(day,1)) {
    if (!weekdays.includes(parse(day).getDay())) continue;
    if (day>=today) available++;
    if (day<=today) used++;
  }
  return {target,actual,remaining,available,percent:target?Math.round(100*actual/target):0,average:available?Math.ceil(remaining/available):null,
    projected:today>end?actual:used?Math.round(actual*(used+available-(today>=start&&today<=end&&weekdays.includes(parse(today).getDay())?1:0))/used):null};
}

export function series(work,f,start,end) {
  const daily=new Map(),weekly=new Map(),months=new Map();
  const touch = key => {
    if(!months.has(key)) months.set(key,{month:key,count:0,produced:0,released:0,received:0});
    return months.get(key);
  };
  for (const item of work.activities.filter(item=>item.status==='done')) {
    const day=item.delivered.slice(0,10), week=monday(day), itemMonth=touch(month(day));
    itemMonth.count++; itemMonth.produced+=item.cents;
    if(between(day,start,end)) {
      daily.set(day,(daily.get(day)||0)+item.cents);
      weekly.set(week,(weekly.get(week)||0)+item.cents);
    }
  }
  for(const item of f.releases.filter(item=>!item.reversedAt)) touch(month(item.at)).released+=reconciledRelease(item);
  for(const item of confirmedReceiptEntries(f)) touch(month(item.date)).received+=item.cents;
  for(const item of f.goals) touch(item.month);
  const sort=map=>[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  return {daily:sort(daily),weekly:sort(weekly),months:[...months.values()].sort((a,b)=>b.month.localeCompare(a.month)).map(row=>({...row,goal:f.goals.find(item=>item.month===row.month)?.monthly||0}))};
}

export const financeAgenda = (work,f,now=localTime()) => ledger(work,f,now).filter(row=>f.preferences.agenda.includes(row.type)
  && !['Estornado','Estornada'].includes(row.status)).map(row=>({
    id:row.type+'-'+row.id, date:row.date,time:row.at.slice(11),area:'finance-work',kind:'finance',title:types[row.type]+' · '+(row.title||'MeuGuru'),
    detail:row.status+' · '+money(row.cents), done:['receipt','release'].includes(row.type), financial:row.type
  }));

export function upcomingFinance(rows, start, days) {
  const end=addDays(start,days-1);
  const selected=rows.filter(row=>between(row.date,start,end));
  return {
    release:sum(selected.filter(row=>row.type==='forecast')),
    receipt:sum(selected.filter(row=>row.expectedReceipt))
  };
}

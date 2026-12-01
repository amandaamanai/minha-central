import { uid, addDays, parse, ymd } from '../../core/utils.js';
import { localTime, validTime } from '../meuguru/model.js';

export const emptyFinance = () => ({ releases:[], withdrawals:[], receipts:[], adjustments:[], goals:[], preferences:{ weekdays:[1,2,3,4,5], agenda:[] } });
export const sum = (items, value = item => item.cents) => items.reduce((total,item)=>total+value(item),0);
const check = (condition,message) => { if (!condition) throw new Error(message); };
export const positive = value => Number.isSafeInteger(value) && value > 0;
export const validDay = day => typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && validTime(day+'T12:00');
const past = (value,now) => validTime(value) && value<=now;
const comment = value => typeof value==='string' ? value.trim() : '';
const adjustment = (f, type, reference, reason, at, details={}) =>
  f.adjustments.push({id:uid(),type,reference,reason:comment(reason),at,...details});
const activeReceipts = (f,id) => f.receipts.filter(item=>item.withdrawalId===id && !item.reversedAt);
export const withdrawalBalance = (f, withdrawal) => {
  const received=sum(activeReceipts(f,withdrawal.id),item=>item.applied);
  return { received, pending:withdrawal.cancelledAt ? 0 : withdrawal.cents-received,
    cancelled:withdrawal.cancelledAt ? withdrawal.cents-received : 0 };
};
export const reconciledRelease = release => release ? Math.min(release.cents, release.originalCents) : 0;
export const released = (f,id) => f.releases.find(item=>item.activityId===id && !item.reversedAt);

// Receipts consume allocations in their recorded order. A cancellation returns only unreceived amounts.
export function allocatedBalances(f, activityId) {
  let pending=0, received=0;
  for (const withdrawal of f.withdrawals) {
    let settled=withdrawalBalance(f,withdrawal).received;
    for (const line of withdrawal.allocations) {
      const paid=Math.min(settled,line.cents);
      if (line.activityId===activityId) {
        received+=paid;
        if (!withdrawal.cancelledAt) pending+=line.cents-paid;
      }
      settled-=paid;
    }
  }
  return {pending,received};
}
export function activityBalance(f, activity, now = localTime()) {
  const release=released(f,activity.id);
  const allocated=allocatedBalances(f,activity.id);
  const available=reconciledRelease(release)-allocated.pending-allocated.received;
  const divergence=f.adjustments.findLast(item=>item.reference===activity.id && ['divergence','resolve'].includes(item.type));
  let status=activity.status!=='done'?'Previsto':release?
    available>0?'Disponível para saque':allocated.pending?'Saque solicitado':allocated.received?'Recebido':'Liberado':
    activity.release<=now?'Liberação prevista atingida':'Aguardando liberação';
  if (!release && f.releases.some(item=>item.activityId===activity.id && item.reversedAt)) status='Liberação estornada';
  if (divergence?.type==='divergence') status='Em divergência';
  return { ...allocated, available, status, release, divergent:divergence?.type==='divergence' };
}

export function confirmReleases(f, work, entries, at, now=localTime()) {
  check(past(at,now) && entries.length && new Set(entries.map(item=>item.activityId)).size===entries.length,'Selecione entregas e informe uma data efetiva válida.');
  const records=entries.map(entry=>{
    const activity=work.activities.find(item=>item.id===entry.activityId);
    check(activity?.status==='done' && activity.delivered<=at && !released(f,activity.id),'A liberação exige uma entrega anterior e ainda sem confirmação.');
    check(Number.isSafeInteger(entry.cents) && entry.cents>=0,'Informe um valor confirmado válido.');
    if (entry.cents!==activity.cents) check(comment(entry.reason),'Justifique a diferença em relação ao valor líquido original.');
    return { id:uid(),activityId:activity.id,cents:entry.cents,originalCents:activity.cents,delivered:activity.delivered,at,reason:comment(entry.reason),reversedAt:'' };
  });
  f.releases.push(...records);
  return records;
}

export function recordWithdrawal(f,work,input,now=localTime()) {
  if (input.operationId && f.withdrawals.some(item=>item.id===input.operationId)) throw new Error('Este saque já foi registrado.');
  check(past(input.at,now) && validDay(input.expected) && input.expected>=input.at.slice(0,10),'Confira a data da solicitação e a previsão de recebimento.');
  check(input.allocations.length && new Set(input.allocations.map(item=>item.activityId)).size===input.allocations.length,'Selecione atividades com saldo.');
  let total=0;
  const allocations=input.allocations.map(line=>{
    const activity=work.activities.find(item=>item.id===line.activityId);
    const balance=activity && activityBalance(f,activity,now);
    check(balance?.release?.at<=input.at && positive(line.cents) && line.cents<=balance.available,'O saque excede o saldo disponível ou antecede a liberação.');
    total+=line.cents;
    return { activityId:line.activityId,releaseId:balance.release.id,cents:line.cents };
  });
  check(positive(total),'Informe um valor total válido.');
  const record={id:input.operationId || uid(),at:input.at,expected:input.expected,cents:total,allocations,destination:comment(input.destination),notes:comment(input.notes),cancelledAt:''};
  f.withdrawals.push(record);
  return record;
}

export function confirmReceipt(f,withdrawal,input,now=localTime()) {
  if (input.operationId && f.receipts.some(item=>item.id===input.operationId)) throw new Error('Este recebimento já foi registrado.');
  const at=input.at.length===10 ? input.at+'T23:59' : input.at;
  const pending=withdrawalBalance(f,withdrawal).pending;
  const timely=input.at.length===10 ? validDay(input.at) && input.at<=now.slice(0,10) : past(input.at,now);
  check(timely && at>=withdrawal.at,'O recebimento precisa ocorrer a partir da solicitação e até o momento atual.');
  check(positive(input.cents) && pending>0,'Informe um valor positivo para um saque pendente.');
  if (input.cents>pending) check(comment(input.notes),'Justifique o valor recebido acima do saldo pendente.');
  const record={ id:input.operationId || uid(),withdrawalId:withdrawal.id,at:input.at,cents:input.cents,applied:Math.min(pending,input.cents),destination:comment(input.destination),notes:comment(input.notes),reversedAt:'' };
  f.receipts.push(record);
  return record;
}

export function cancelWithdrawal(f,withdrawal,reason,at=localTime()) {
  check(withdrawalBalance(f,withdrawal).pending>0 && comment(reason),'Informe o motivo para cancelar o saldo pendente.');
  check(at>=withdrawal.at,'A data de cancelamento precisa ser posterior à solicitação.');
  withdrawal.cancelledAt=at;
  adjustment(f,'cancel',withdrawal.id,reason,at);
}
export function reverseReceipt(f,receipt,reason,at=localTime()) {
  check(!receipt.reversedAt && comment(reason) && at>=receipt.at,'Informe o motivo do estorno.');
  receipt.reversedAt=at;
  adjustment(f,'reverse-receipt',receipt.id,reason,at,{cents:receipt.cents});
}
export function reverseRelease(f,release,reason,at=localTime()) {
  const used=allocatedBalances(f,release.activityId);
  check(!release.reversedAt && !used.pending && !used.received && comment(reason) && at>=release.at,'Estorne ou cancele os vínculos ativos antes de estornar a liberação e informe o motivo.');
  release.reversedAt=at;
  adjustment(f,'reverse-release',release.activityId,reason,at,{cents:release.cents,releaseId:release.id});
}
export function recordDivergence(f,activity,reason,resolve=false,at=localTime()) {
  check(activity.status==='done' && comment(reason),'Informe o motivo da divergência ou da resolução.');
  adjustment(f,resolve?'resolve':'divergence',activity.id,reason,at);
}
export function adjustForecast(f,activity,value,reason,at=localTime()) {
  check(activity.delivered && validTime(value) && value>=activity.delivered && comment(reason),'Informe uma previsão válida e a justificativa.');
  adjustment(f,'forecast',activity.id,reason,at,{previous:activity.release,next:value});
  activity.release=value;
}

// The receipt identifier is the stable future bank-entry key.
export const confirmedReceiptEntries = f => f.receipts.filter(item=>!item.reversedAt)
  .map(({id,at,cents,applied,destination})=>({source:'meuguru',sourceId:id,date:at.slice(0,10),cents:applied,unreconciledCents:cents-applied,destination}));

export const monthStart = date => date.slice(0,7)+'-01';
export function nextMonth(date,offset=1) {
  const value=parse(monthStart(date));
  value.setMonth(value.getMonth()+offset);
  return ymd(value);
}
export const monday = date => addDays(date,-((parse(date).getDay()+6)%7));
export function goalPeriod(kind,date) {
  if (kind==='daily') return [date,date];
  if (kind==='weekly') { const start=monday(date); return [start,addDays(start,6)]; }
  return [monthStart(date),addDays(nextMonth(date),-1)];
}
export const periodShortcuts={today:'Hoje',week:'Esta semana',month:'Este mês',previous:'Mês anterior',year:'Este ano',custom:'Personalizado'};
export function shortcutRange(key,date) {
  const start = key==='previous' ? nextMonth(date,-1) : monthStart(date);
  if (key==='today') return {start:date,end:date};
  if (key==='week') return {start:monday(date),end:addDays(monday(date),6)};
  if (key==='year') return {start:date.slice(0,4)+'-01-01',end:date.slice(0,4)+'-12-31'};
  return {start,end:addDays(nextMonth(start),-1)};
}

export function copyPreviousGoals(f,date) {
  const month=date.slice(0,7);
  const previous=f.goals.find(item=>item.month===nextMonth(date,-1).slice(0,7));
  check(previous,'O mês anterior não possui metas configuradas.');
  const {daily,weekly,monthly,receipt,weekdays}=previous;
  saveGoals(f,month,{daily,weekly,monthly,receipt},weekdays);
}

export const goalKinds={daily:'Produção diária',weekly:'Produção semanal',monthly:'Produção mensal',receipt:'Recebimento mensal'};

export function saveGoals(f,month,values,weekdays) {
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month),'Selecione um mês válido.');
  check(weekdays.every(day=>Number.isInteger(day)&&day>=0&&day<=6) && new Set(weekdays).size===weekdays.length,'Dias de trabalho inválidos.');
  check(Object.keys(goalKinds).every(key=>Number.isSafeInteger(values[key]) && values[key]>=0),'Informe valores de meta válidos.');
  const record={month,...values,weekdays:[...weekdays]};
  f.goals=f.goals.filter(item=>item.month!==month).concat(record);
  f.preferences.weekdays=[...weekdays];
}

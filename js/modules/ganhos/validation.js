import { validDay, positive, sum, allocatedBalances, reconciledRelease } from './model.js';
import { validTime } from '../meuguru/model.js';

const id = value => typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
const money = value => Number.isSafeInteger(value) && value>=0;
const text = value => typeof value==='string';
const end = (value,start) => value==='' || validTime(value) && value>=start;
const optional = (obj,key,test) => obj[key]===undefined || test(obj[key]);
const dates = value => Array.isArray(value) && value.every(day=>Number.isInteger(day)&&day>=0&&day<=6) && new Set(value).size===value.length;
const distinct = values => new Set(values).size===values.length;
export const agendaTypes=['forecast','release','withdrawal','receipt','pending'];

export function validateFinance(finance,work) {
  const assert = (test,message='Os registros financeiros do backup são inválidos.')=>{if(!test) throw new Error(message);};
  assert(finance && ['releases','withdrawals','receipts','adjustments','goals'].every(key=>Array.isArray(finance[key])));
  const {releases,withdrawals,receipts,adjustments,goals,preferences}=finance;
  const byId = items => {
    assert(items.every(item=>item && id(item.id)) && distinct(items.map(item=>item.id)));
    return new Map(items.map(item=>[item.id,item]));
  };
  const activityMap=byId(work.activities), releaseMap=byId(releases), withdrawalsMap=byId(withdrawals), receiptMap=byId(receipts);
  byId(adjustments);
  const active = new Set();
  for (const item of releases) {
    const activity=activityMap.get(item.activityId);
    assert(activity?.status==='done' && activity.cents===item.originalCents && activity.delivered===item.delivered,
      'A entrega tem vínculo financeiro. Preserve a atividade, o valor líquido e a data original de entrega.');
    assert(money(item.cents)&&validTime(item.at)&&item.at>=item.delivered&&end(item.reversedAt,item.at)&&text(item.reason)&&(item.cents===item.originalCents||item.reason.trim()));
    if (!item.reversedAt) { assert(!active.has(item.activityId)); active.add(item.activityId); }
  }
  for (const item of withdrawals) {
    assert(positive(item.cents)&&validTime(item.at)&&validDay(item.expected)&&item.expected>=item.at.slice(0,10)&&end(item.cancelledAt,item.at)&&text(item.notes)&&text(item.destination));
    assert(Array.isArray(item.allocations)&&item.allocations.length&&item.allocations.every(line=>{
      const release = releaseMap.get(line?.releaseId);
      return release && release.activityId===line.activityId && release.at<=item.at && (!release.reversedAt || release.reversedAt>=item.at) && positive(line.cents)&&line.cents<=reconciledRelease(release);
    }));
    assert(distinct(item.allocations.map(line=>line.activityId)) && sum(item.allocations)===item.cents);
  }
  for (const item of receipts) {
    const parent=withdrawalsMap.get(item.withdrawalId);
    const endOfStamp=item.at?.length===10 ? item.at+'T23:59' : item.at;
    const startOfStamp=item.at?.length===10 ? item.at+'T00:00' : item.at;
    assert(parent && (validDay(item.at)||validTime(item.at)) && endOfStamp>=parent.at && (!parent.cancelledAt || startOfStamp<=parent.cancelledAt) && positive(item.cents)&&positive(item.applied)&&item.applied<=item.cents&&(item.applied===item.cents||text(item.notes)&&item.notes.trim())&&end(item.reversedAt,item.at)&&text(item.destination)&&text(item.notes));
  }
  for (const item of withdrawals) assert(sum(receipts.filter(receipt=>receipt.withdrawalId===item.id&&!receipt.reversedAt),receipt=>receipt.applied)<=item.cents);
  for (const activity of work.activities) {
    const balance = allocatedBalances(finance,activity.id);
    const current = releases.find(item=>item.activityId===activity.id&&!item.reversedAt);
    assert(balance.pending+balance.received<=reconciledRelease(current),'Os vínculos financeiros excedem a liberação confirmada.');
  }
  const targets = { cancel:withdrawalsMap,'reverse-receipt':receiptMap, 'reverse-release':activityMap, forecast:activityMap, divergence:activityMap, resolve:activityMap };
  for (const item of adjustments) {
    assert(Object.hasOwn(targets,item.type) && targets[item.type].has(item.reference) && text(item.reason) && item.reason.trim() && validTime(item.at) &&
      optional(item,'cents',money)&&optional(item,'previous',validTime)&&optional(item,'next',validTime)&&optional(item,'releaseId',value=>releaseMap.has(value)),
      'A atividade tem histórico financeiro vinculado. Preserve o registro ou arquive a atividade.');
  }
  assert(goals.every(item=>item && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month) && ['daily','weekly','monthly','receipt'].every(key=>money(item[key])) && dates(item.weekdays))&&distinct(goals.map(item=>item.month)));
  assert(preferences && dates(preferences.weekdays)&&Array.isArray(preferences.agenda)&&distinct(preferences.agenda)&&preferences.agenda.every(type=>agendaTypes.includes(type)));
  return finance;
}

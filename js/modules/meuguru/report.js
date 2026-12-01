import { dateInput } from './dates.js';
import { localTime, urgency, toCents } from './model.js';

const sum = items => items.reduce((total, item) => total + item.cents, 0);
const counts = (items, values) => {
  const result = new Map();
  for (const item of items) {
    for (const value of values(item)) result.set(value, (result.get(value) || 0) + 1);
  }
  return [...result.entries()].sort((a,b) => b[1] - a[1]);
};
export function toolIds(work, activity) {
  const associated = work.accounts.filter(account => activity.accountIds.includes(account.id)).map(account=>account.toolId);
  return [...new Set([...activity.toolIds,...associated])];
}
export const pendingCorrections = (work,id) => work.corrections.filter(item => item.activityId === id && item.status === 'open');

export function report(work, month, now = new Date()) {
  const stamp = localTime(now);
  const current = work.activities.filter(item=>!item.archived && item.status !== 'done');
  const produced = work.activities.filter(item=>item.status === 'done');
  const delivered = produced.filter(item=>item.delivered.startsWith(month));
  const total = sum(delivered);
  const periodItems = work.activities.filter(item=>item.created.startsWith(month) || item.delivered.startsWith(month));
  const recent = current.filter(item=>+new Date(item.due) >= +now && +new Date(item.due)-+now <= 86400000);
  const liveIds = new Set(work.activities.filter(item=>!item.archived).map(item=>item.id));
  return {
    todo:current.filter(item=>item.status==='todo').length,
    doing:current.filter(item=>item.status==='doing').length,
    late:current.filter(item=>urgency(item,work.preferences,now).level==='late').length,
    today:current.filter(item=>item.due.startsWith(stamp.slice(0,10))).length,
    soon:recent.length,
    pendingCorrections:work.corrections.filter(item=>item.status==='open' && liveIds.has(item.activityId)).length,
    count:delivered.length, total, average:delivered.length ? Math.round(total/delivered.length) : 0,
    forecast:sum(current),
    waiting:sum(produced.filter(item=>item.release>stamp)), reached:sum(produced.filter(item=>item.release<=stamp)),
    created:work.activities.filter(item=>item.created.startsWith(month)).length,
    days:counts(delivered,item=>[item.delivered.slice(0,10)]).sort((a,b)=>a[0].localeCompare(b[0])),
    months:[...produced.reduce((values,item)=>{
      const key=item.delivered.slice(0,7);
      values.set(key,(values.get(key)||0)+item.cents);return values;
    },new Map())].sort((a,b)=>a[0].localeCompare(b[0])).slice(-12),
    categories:counts(periodItems,item=>[item.category || '']), tools:counts(periodItems,item=>toolIds(work,item)),
    accounts:counts(periodItems,item=>item.accountIds)
  };
}

const searchable = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR');
export function filterActivities(work, filters = {}) {
  const matchesText = (value, query) => !query || searchable(value).includes(searchable(query));
  const min = filters.min ? toCents(filters.min) : 0;
  const max = filters.max ? toCents(filters.max) : Infinity;
  if (min > max) throw new Error('O valor mínimo deve ser menor ou igual ao máximo.');
  const field = ['due','cents','created','delivered'].includes(filters.sort) ? filters.sort : 'due';
  const result = work.activities.filter(item =>
    (!filters.active || !item.archived)
    && (!filters.query || matchesText(item.code,filters.query) || matchesText(item.title,filters.query))
    && matchesText(item.code,filters.code) && matchesText(item.title,filters.title)
    && (!filters.category || item.category===filters.category)
    && (!filters.status || item.status===filters.status)
    && (!filters.tool || toolIds(work,item).includes(filters.tool))
    && (!filters.email || work.accounts.some(account=>item.accountIds.includes(account.id) && matchesText(account.email,filters.email)))
    && (!filters.priority || item.priority===filters.priority)
    && (!filters.period || (filters.history ? [item.created,item.delivered] : [item.due]).some(date=>date.startsWith(filters.period)))
    && (!filters.corrections || pendingCorrections(work,item.id).length)
    && (!filters.hideOlderDone || item.status!=='done' || item.delivered.slice(0,10) >= filters.hideOlderDone)
    && item.cents >= min && item.cents <= max);
  const compare = (a,b) => typeof a[field] === 'number' ? a[field] - b[field] : a[field].localeCompare(b[field]);
  return result.sort((a,b)=>(filters.direction==='desc' ? -1 : 1)*compare(a,b) || a.title.localeCompare(b.title,'pt-BR'));
}

export function workEvents(work) {
  const active = new Map(work.activities.filter(item=>!item.archived).map(item=>[item.id,item]));
  const event = (id, activity, kind, due, title, done) => {
    const hour = Number(due.slice(11,13));
    return { id, activityId:activity.id, area:'work', kind, date:due.slice(0,10), time:due.slice(11), title, done,
      period:hour<12?'manha':hour<18?'tarde':'noite' };
  };
  return [
    ...[...active.values()].map(item=>event(item.id,item,'work',item.due,item.title,item.status==='done')),
    ...work.corrections.filter(item=>item.due && active.has(item.activityId)).map(item=>
      event(item.id,active.get(item.activityId),'correction',item.due,'Correção · '+active.get(item.activityId).title,item.status==='done'))
  ];
}

export function csv(work, items) {
  const cell = value => {
    const text = String(value ?? '');
    return '"' + (/^[\s]*[=+\-@\t\r\n]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
  };
  const rows = [['Código','Atividade','Categoria','Prazo','Status','Ferramentas','Contas','Valor líquido (BRL)','Cadastro','Entrega','Liberação prevista','Correções']];
  for (const item of items) rows.push([
    item.code,item.title,work.categories.find(value=>value.id===item.category)?.name,dateInput(item.due),
    {todo:'A fazer',doing:'Fazendo',done:'Finalizado'}[item.status],
    work.tools.filter(value=>toolIds(work,item).includes(value.id)).map(value=>value.name).join(', '),
    work.accounts.filter(value=>item.accountIds.includes(value.id)).map(value=>value.email).join(', '),
    (item.cents/100).toFixed(2).replace('.',','),dateInput(item.created),dateInput(item.delivered),dateInput(item.release),
    work.corrections.filter(value=>value.activityId===item.id).map(value=>value.description).join(' | ')
  ]);
  return '\uFEFF' + rows.map(row=>row.map(cell).join(';')).join('\r\n');
}

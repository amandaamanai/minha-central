import { validDay, sum, confirmedReceiptEntries } from '../ganhos/model.js';
import { boxBalance, debtPosition, frequencies, invoices, monthOK } from './model.js';

const obj=value=>value&&typeof value==='object'&&!Array.isArray(value);
const str=value=>typeof value==='string';
const id=value=>str(value)&&/^[a-z0-9_-]{1,128}$/i.test(value);
const integer=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const bool=value=>typeof value==='boolean';
const color=value=>str(value)&&/^#[a-f0-9]{6}$/i.test(value);
const optionalDay=value=>value===''||validDay(value);
const shape=(value,fields)=>obj(value)&&Object.entries(fields).every(([key,test])=>test(value[key]));
const list=(value,test)=>Array.isArray(value)&&value.every(test);
const unique=(value)=>new Set(value).size===value.length;
const oneOf=choices=>value=>choices.includes(value);

export function validatePersonal(p,finance){
  const check=(value,message='O backup contém registros inválidos de Finanças Pessoais.')=>{if(!value)throw new Error(message);};
  check(obj(p));
  const group=key=>{
    check(list(p[key],value=>obj(value)&&id(value.id))&&unique(p[key].map(item=>item.id)));
    return new Map(p[key].map(item=>[item.id,item]));
  };
  const accounts=group('accounts'),entries=group('entries'),cards=group('cards'),purchases=group('purchases');
  const debts=group('debts'),boxes=group('boxes'),reservations=group('reservations'),rules=group('rules');
  const maybe=map=>value=>value===''||map.has(value);
  const positive=value=>integer(value,1);
  const signed=Number.isSafeInteger;
  const activeSources=new Map(confirmedReceiptEntries(finance).map(item=>[item.sourceId,item]));
  for(const key of ['categories','sources'])check(list(p[key],value=>str(value)&&value.trim())&&unique(p[key]));
  const common={name:value=>str(value)&&value.trim().length>0,archived:bool};
  for(const item of accounts.values())check(shape(item,{...common,institution:str,type:oneOf(['bank','wallet','cash']),opening:signed,opened:validDay,color,notes:str}));
  for(const item of cards.values())check(shape(item,{...common,institution:str,limit:positive,close:value=>integer(value,1,31),due:value=>integer(value,1,31),account:maybe(accounts),color}));
  for(const item of purchases.values()){
    check(shape(item,{card:value=>cards.has(value),title:str,category:value=>p.categories.includes(value),date:validDay,cents:positive,cancelled:bool,notes:str,
      parts:value=>list(value,part=>shape(part,{month:monthOK,cents:positive})),
      refunds:value=>list(value,refund=>shape(refund,{id,month:monthOK,cents:positive,reason:value=>str(value)&&value.trim(),date:validDay}))}));
    check(item.parts.length>0&&item.parts.length<=120&&sum(item.parts)===item.cents&&sum(item.refunds)<=item.cents);
    check(item.parts.every(part=>part.month>=item.date.slice(0,7))&&item.refunds.every(refund=>refund.date>=item.date&&refund.month>=refund.date.slice(0,7)));
  }
  const invoiceIds=new Set();
  for(const item of purchases.values()) if(!item.cancelled)for(const part of [...item.parts,...item.refunds])invoiceIds.add(item.card+'|'+part.month);
  for(const item of debts.values())check(shape(item,{...common,creditor:str,original:positive,opening:value=>integer(value),date:validDay,due:validDay,count:value=>integer(value,1,360),installment:positive,interest:str,notes:str})&&item.due>=item.date);
  for(const item of entries.values()){
    check(shape(item,{kind:oneOf(['income','expense','transfer','adjustment','invoice','debt']),title:str,account:maybe(accounts),cents:signed,date:validDay,due:validDay,paid:optionalDay,status:str,notes:str}));
    const account=accounts.get(item.account);
    if(item.status==='settled')check(account&&validDay(item.paid)&&item.paid>=account.opened,'A data efetiva de uma movimentação antecede a abertura da conta.');
    if(item.kind!=='adjustment')check(positive(item.cents));
    if(item.kind==='income'||item.kind==='expense'){
      const income=item.kind==='income';
      check((income?p.sources:p.categories).includes(item.category)&&str(item.method)&&maybe(rules)(item.ruleId)&&str(item.occurrence)
        &&(income?['planned','confirmed','settled','cancelled']:['planned','pending','settled','cancelled']).includes(item.status));
      if(item.occurrence)check(item.ruleId&&item.occurrence.startsWith(item.ruleId+'|')&&validDay(item.occurrence.split('|')[1]));
    }else{
      check(item.status==='settled');
      if(item.kind==='transfer')check(item.destination!==item.account&&accounts.has(item.destination)&&item.paid>=accounts.get(item.destination).opened);
      if(item.kind==='adjustment')check(item.cents!==0&&item.notes.trim());
      if(['invoice','debt'].includes(item.kind))check(integer(item.principal)&&item.principal<=item.cents&&(item.kind==='invoice'?invoiceIds.has(item.reference):debts.has(item.reference)));
    }
  }
  check(invoices(p).every(item=>item.paid<=Math.max(0,item.total)));
  check([...debts.values()].every(item=>debtPosition(p,item).pending>=0));
  for(const item of boxes.values())check(shape(item,{...common,account:maybe(accounts),target:positive,due:optionalDay,color,icon:str,notes:str})&&boxBalance(p,item.id,'9998-12-31')>=0);
  for(const item of reservations.values())check(shape(item,{box:value=>boxes.has(value),date:validDay,cents:value=>signed(value)&&value!==0,notes:str,override:bool})&&(!item.override||item.notes.trim()));
  for(const box of boxes.values()){
    let running=0;
    for(const item of p.reservations.filter(entry=>entry.box===box.id).sort((a,b)=>a.date.localeCompare(b.date))) {
      running+=item.cents;
      check(running>=0,'Uma retirada antecede a reserva que a financia.');
    }
  }
  for(const item of rules.values()){
    check(list(item.versions,version=>shape(version,{kind:oneOf(['income','expense']),title:str,frequency:value=>Object.hasOwn(frequencies,value),category:str,cents:positive,start:validDay,end:optionalDay,effective:validDay,
      day:value=>integer(value,1,31),account:maybe(accounts),card:maybe(cards),paused:bool,method:str,notes:str})&&(version.kind==='income'?p.sources:p.categories).includes(version.category)
      &&(!version.end||version.end>=version.start)));
    check(item.versions.length&&item.versions.every((version,index)=>!index||version.effective>item.versions[index-1].effective));
  }
  const occurrenceKeys=[...entries.values(),...purchases.values()].map(item=>item.occurrence).filter(Boolean);
  check(unique(occurrenceKeys)&&occurrenceKeys.every(value=>str(value)&&rules.has(value.split('|')[0])&&validDay(value.split('|')[1])));
  check(list(p.budgets,item=>shape(item,{month:monthOK,cents:positive,repeat:bool}))&&unique(p.budgets.map(item=>item.month)));
  const sourceIds=new Set(finance.receipts.map(item=>item.id));
  check(list(p.links,link=>shape(link,{sourceId:value=>sourceIds.has(value),account:value=>accounts.has(value),entryId:maybe(entries),mode:oneOf(['new','existing','opening']),reversed:bool}))&&unique(p.links.map(link=>link.sourceId)));
  for(const link of p.links){
    const related=entries.get(link.entryId),active=activeSources.get(link.sourceId);
    check(link.reversed===!active && (link.mode==='opening'? !link.entryId && (!active||active.date<=accounts.get(link.account).opened) :
      related?.kind==='income'&&related.sourceId===link.sourceId&&related.account===link.account
      &&(link.reversed?related.status==='cancelled':related.status==='settled'&&related.cents===active.cents
      &&(link.mode!=='new'||related.paid===active.date))));
  }
  check([...entries.values()].every(item=>!item.sourceId||p.links.some(link=>link.sourceId===item.sourceId&&link.entryId===item.id)));
  check(shape(p.prefs,{setup:bool,agenda:bool,reminders:value=>list(value,oneOf([7,3,1,0,-1]))&&unique(value)}));
  return p;
}

import { uid, addDays, parse, ymd, diff, today } from '../../core/utils.js';
import { validDay, nextMonth, monthStart, sum, confirmedReceiptEntries } from '../ganhos/model.js';

export const methods=['Pix','Débito','Crédito','Dinheiro','Boleto','Outras'];
export const frequencies={weekly:'Semanal',monthly:'Mensal',quarterly:'Trimestral',annual:'Anual'};
export const emptyPersonal=()=>({
  accounts:[], entries:[], cards:[], purchases:[], rules:[], debts:[], boxes:[], reservations:[], budgets:[], links:[],
  categories:['Alimentação','Faculdade','Roupas','Transporte','Assinaturas de IA','Lazer','Beleza','Contas domésticas','Outros'],
  sources:['MeuGuru','Auxílio universitário','Outras receitas'], prefs:{setup:false,reminders:[7,3,1,0,-1],agenda:true}
});
export function requireValue(test,message){if(!test)throw new Error(message);}
export const centsOK=value=>Number.isSafeInteger(value);
export const monthOK=value=>typeof value==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && validDay(value+'-01');
const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const positive=value=>centsOK(value)&&value>0;
const text=value=>String(value ?? '').trim();
export const endMonth=month=>addDays(nextMonth(month+'-01'),-1);
export function atMonth(month,day) {
  return month+'-'+String(Math.min(day,Number(endMonth(month).slice(8)))).padStart(2,'0');
}
const offsetMonth=(month,offset)=>nextMonth(month+'-01',offset).slice(0,7);
const byId=(items,id)=>items.find(item=>item.id===id);
const activeAccount=(p,id)=>{const item=byId(p.accounts,id);requireValue(item&&!item.archived,'Selecione uma conta ativa.');return item;};

export function saveAccount(p,input,id){
  requireValue(text(input.name)&&text(input.institution)&&validDay(input.opened)&&centsOK(input.opening),'Informe nome, instituição, data e saldo inicial válidos.');
  requireValue(['bank','wallet','cash'].includes(input.type),'Escolha o tipo da conta.');
  const old=byId(p.accounts,id);
  if(old && p.entries.some(item=>item.account===id||item.destination===id)){
    requireValue(old.opened===input.opened&&old.opening===input.opening,'Use a conciliação com justificativa para ajustar um saldo com movimentações.');
  }
  const item={id:old?.id||uid(),name:text(input.name),institution:text(input.institution),type:input.type,color:input.color,opened:input.opened,opening:input.opening,notes:text(input.notes),archived:old?.archived||false};
  if(old) Object.assign(old,item); else p.accounts.push(item);
  p.prefs.setup=true;
  return old||item;
}

// A settled entry is the only source of movements in account balances.
export const settled=item=>Boolean(item.paid && item.status==='settled');
export function balance(p,id,date=today()){
  const account=byId(p.accounts,id);
  if(!account||account.opened>date)return 0;
  return account.opening + sum(p.entries.filter(item=>settled(item)&&item.paid<=date&&item.paid>=account.opened),item=>{
    if(item.kind==='transfer')return (item.destination===id?item.cents:0)-(item.account===id?item.cents:0);
    if(item.account!==id)return 0;
    return ['income','adjustment'].includes(item.kind)?item.cents:-item.cents;
  });
}

const statuses={income:['planned','confirmed','settled','cancelled'],expense:['planned','pending','settled','cancelled']};
export function saveEntry(p,input,id){
  const previous=byId(p.entries,id);
  requireValue(!previous||!previous.sourceId,'Receitas conciliadas são controladas pelo recebimento de origem.');
  requireValue(text(input.title)&&positive(input.cents)&&validDay(input.date)&&validDay(input.due),'Informe descrição, valor e datas válidos.');
  requireValue(statuses[input.kind]?.includes(input.status),'Informe um status válido.');
  const category=input.kind==='income'?p.sources:p.categories;
  requireValue(category.includes(input.category),'Selecione uma classificação válida.');
  if(input.account && input.account!==previous?.account) activeAccount(p,input.account);
  if(input.status==='settled'){
    const account=byId(p.accounts,input.account);
    requireValue(account&&validDay(input.paid)&&input.paid>=account.opened&&input.paid<=today(),'Informe uma conta e data efetiva entre a abertura e hoje.');
  }
  const item={id:previous?.id||uid(),kind:input.kind,title:text(input.title),cents:input.cents,category:input.category,
    date:input.date,due:input.due,paid:input.status==='settled'?input.paid:'',status:input.status,account:input.account||'',
    method:input.kind==='expense'?input.method:'',notes:text(input.notes),ruleId:previous?.ruleId||'',occurrence:previous?.occurrence||''};
  if(previous)Object.assign(previous,item); else p.entries.push(item);
  return previous||item;
}

function cashRecord(p,item){
  const account=activeAccount(p,item.account);
  requireValue(validDay(item.paid)&&item.paid>=account.opened&&item.paid<=today(),'A movimentação precisa ter data entre a abertura da conta e hoje.');
  const record={...item,id:uid(),date:item.paid,due:item.paid,status:'settled'};
  p.entries.push(record);return record;
}
export function transfer(p,{account,destination,cents,paid,notes=''}){
  const target=activeAccount(p,destination);
  requireValue(account!==destination&&positive(cents)&&paid>=target.opened,'Selecione contas diferentes, valor positivo e data a partir da abertura de ambas.');
  return cashRecord(p,{kind:'transfer',title:'Transferência entre contas',account,destination,cents,paid,notes:text(notes)});
}
export function adjust(p,{account,cents,paid,notes}){
  requireValue(centsOK(cents)&&cents!==0&&text(notes),'Informe um ajuste e a justificativa.');
  return cashRecord(p,{kind:'adjustment',title:'Ajuste de conciliação',account,cents,paid,notes:text(notes)});
}

export function linkReceipt(p,finance,id,{account='',mode='new',entryId=''}={}){
  const existing=p.links.find(link=>link.sourceId===id);
  if(existing)return existing;
  const receipt=confirmedReceiptEntries(finance).find(item=>item.sourceId===id);
  requireValue(receipt,'Selecione um recebimento confirmado e conciliável.');
  requireValue(['new','opening','existing'].includes(mode),'Selecione como conciliar o recebimento.');
  const bank=activeAccount(p,account);
  let entry;
  if(mode==='new'){
    requireValue(receipt.date>=bank.opened,'Esta data antecede a abertura. Use saldo inicial ou associe uma receita existente.');
    requireValue(!p.entries.some(item=>item.kind==='income'&&settled(item)&&!item.sourceId&&
      item.account===account&&item.paid===receipt.date&&item.cents===receipt.cents&&item.category==='MeuGuru'),
      'Já existe uma receita MeuGuru com essa data, conta e valor. Escolha Vincular receita existente.');
    entry={id:uid(),kind:'income',account,sourceId:id,title:'Recebimento MeuGuru',category:'MeuGuru',cents:receipt.cents,date:receipt.date,due:receipt.date,paid:receipt.date,status:'settled',method:'',notes:'',ruleId:'',occurrence:''};
    if(!p.sources.includes('MeuGuru'))p.sources.push('MeuGuru');
    p.entries.push(entry);
  } else if(mode==='existing'){
    entry=byId(p.entries,entryId);
    requireValue(entry?.kind==='income'&&settled(entry)&&entry.cents===receipt.cents&&entry.account===account&&!entry.sourceId,
      'Escolha uma receita recebida, com o mesmo valor e conta, ainda sem vínculo.');
    entry.sourceId=id;
  } else requireValue(receipt.date<=bank.opened,'A marcação no saldo inicial exige que o recebimento seja anterior ou da data de abertura.');
  const link={sourceId:id,entryId:entry?.id||'',account,mode,reversed:false};
  p.links.push(link);return link;
}
export function syncReceipts(p,finance){
  const active=new Map(confirmedReceiptEntries(finance).map(item=>[item.sourceId,item]));
  for(const link of p.links){
    const receipt=active.get(link.sourceId);
    const entry=byId(p.entries,link.entryId);
    if(!receipt){
      link.reversed=true;
      if(entry)entry.status='cancelled';
    }else{
      link.reversed=false;
      if(entry){
        entry.status='settled';
        if(link.mode==='new'){entry.cents=receipt.cents;entry.paid=receipt.date;entry.date=receipt.date;entry.due=receipt.date;}
      }
    }
  }
}

export function saveCard(p,input,id){
  requireValue(text(input.name)&&text(input.institution)&&positive(input.limit)&&integer(input.close,1,31)&&integer(input.due,1,31),'Informe nome, instituição, limite e dias de fechamento e vencimento.');
  const old=byId(p.cards,id);
  if(input.account&&input.account!==old?.account)activeAccount(p,input.account);
  const item={...input,id:old?.id||uid(),archived:old?.archived||false};
  if(old)Object.assign(old,item);else p.cards.push(item);
  return old||item;
}
export function firstInvoice(card,date){
  const month=date.slice(0,7);
  const closing=offsetMonth(month,date>atMonth(month,card.close)?1:0);
  return offsetMonth(closing,card.due<=card.close?1:0);
}
export function splitCents(cents,count){
  requireValue(positive(cents)&&integer(count,1,120)&&count<=cents,'Informe valor positivo e de 1 a 120 parcelas com pelo menos um centavo cada.');
  const base=Math.floor(cents/count), remainder=cents%count;
  return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));
}
const invoiceKey=(card,month)=>card+'|'+month;
const paidInvoice=(p,card,month)=>p.entries.some(item=>item.kind==='invoice'&&item.reference===invoiceKey(card,month)&&settled(item));
export function savePurchase(p,input,id){
  const card=byId(p.cards,input.card),old=byId(p.purchases,id);
  requireValue(card&&(!card.archived||old?.card===card.id)&&text(input.title)&&validDay(input.date)&&p.categories.includes(input.category),'Confira cartão, título, categoria e data.');
  requireValue(!old||!old.parts.some(part=>paidInvoice(p,old.card,part.month)),'A compra tem parcelas em fatura com pagamento. Registre um estorno ou antecipe apenas parcelas ainda não pagas.');
  const first=input.first||firstInvoice(card,input.date);
  requireValue(monthOK(first)&&first>=input.date.slice(0,7),'A primeira fatura deve ser do mês da compra ou posterior.');
  const parts=splitCents(input.cents,input.count).map((cents,i)=>({cents,month:offsetMonth(first,i)}));
  requireValue(parts.every(part=>!paidInvoice(p,card.id,part.month)),'Escolha faturas que ainda não tenham pagamento.');
  const item={id:old?.id||uid(),card:card.id,title:text(input.title),category:input.category,date:input.date,cents:input.cents,parts,notes:text(input.notes),cancelled:false,refunds:[]};
  if(old){requireValue(!old.cancelled&&!old.refunds.length,'Compra cancelada ou estornada não pode ser editada.');Object.assign(old,item);}
  else p.purchases.push(item);
  return old||item;
}
export function advancePurchase(p,item,target){
  requireValue(!item.cancelled&&monthOK(target)&&target>=item.date.slice(0,7)&&!paidInvoice(p,item.card,target),'Escolha fatura de destino sem pagamento.');
  item.parts=item.parts.map(part=>part.month>target&&!paidInvoice(p,item.card,part.month)?{...part,month:target}:part);
}
export function cancelPurchase(p,item){
  requireValue(!item.parts.some(part=>paidInvoice(p,item.card,part.month))&&!item.refunds.length,'Compra vinculada a pagamentos ou estornos. Registre um estorno na fatura.');
  item.cancelled=true;
}
export function refundPurchase(p,item,month,cents,reason,date=today()){
  requireValue(!item.cancelled&&monthOK(month)&&month>=date.slice(0,7)&&!paidInvoice(p,item.card,month)&&positive(cents)&&text(reason)&&validDay(date)&&date>=item.date&&date<=today(),'Informe valor, motivo, data e fatura futura ou atual sem pagamento.');
  requireValue(sum(item.refunds)+cents<=item.cents,'O estorno excede o valor da compra.');
  item.refunds.push({id:uid(),cents,month,reason:text(reason),date});
}

export function invoices(p){
  const map=new Map();
  const get=(card,month)=>{
    const key=invoiceKey(card,month);
    if(!map.has(key))map.set(key,{id:key,card,month,items:[],paid:0,charges:0,due:atMonth(month,byId(p.cards,card).due)});
    return map.get(key);
  };
  for(const item of p.purchases.filter(x=>!x.cancelled)){
    item.parts.forEach((part,i)=>get(item.card,part.month).items.push({...part,title:item.title,category:item.category,part:i+1,count:item.parts.length}));
    item.refunds.forEach(refund=>get(item.card,refund.month).items.push({...refund,cents:-refund.cents,title:'Estorno · '+item.title,category:item.category}));
  }
  for(const payment of p.entries.filter(item=>item.kind==='invoice'&&settled(item))){
    const [card,month]=payment.reference.split('|');
    const invoice=get(card,month);
    invoice.paid+=payment.principal;
    invoice.charges+=payment.cents-payment.principal;
  }
  const result=[...map.values()].map(item=>({...item,total:sum(item.items),pending:sum(item.items)-item.paid}));
  // Unused credit carries forward, without rewriting paid invoices.
  for(const card of p.cards){
    let credit=0;
    for(const item of result.filter(x=>x.card===card.id).sort((a,b)=>a.month.localeCompare(b.month))){
      const net=item.pending-credit;
      item.pending=Math.max(0,net);
      credit=Math.max(0,-net);
      item.credit=credit;
    }
  }
  return result.sort((a,b)=>a.month.localeCompare(b.month));
}
export function payInvoice(p,id,{account,paid,principal,charges=0,notes=''}){
  const invoice=invoices(p).find(item=>item.id===id);
  requireValue(invoice&&centsOK(principal)&&principal>=0&&principal<=invoice.pending&&centsOK(charges)&&charges>=0&&positive(principal+charges),'Informe principal até o saldo da fatura e encargos válidos.');
  return cashRecord(p,{kind:'invoice',title:'Pagamento de fatura',account,paid,cents:principal+charges,principal,reference:id,notes:text(notes)});
}

export function saveRule(p,input,id,date=today()){
  requireValue(text(input.title)&&Object.hasOwn(frequencies,input.frequency)&&validDay(input.start)&&(!input.end||validDay(input.end)&&input.end>=input.start)
    &&positive(input.cents)&&integer(input.day,1,31),'Informe descrição, valor, frequência e datas válidas.');
  requireValue(['income','expense'].includes(input.kind)&&(input.kind==='income'?p.sources:p.categories).includes(input.category),'Escolha uma classificação válida.');
  requireValue(!input.card||input.kind==='expense'&&byId(p.cards,input.card),'Selecione um cartão válido.');
  if(input.account)activeAccount(p,input.account);
  const old=byId(p.rules,id);
  const revision={...input,effective:old?date:input.start};
  if(old){
    old.versions=old.versions.filter(item=>item.effective<date).concat(revision);
    return old;
  }
  const record={id:uid(),versions:[revision]};
  p.rules.push(record);return record;
}
export function occurrences(p,start,end){
  const rows=[];
  if(end<start)return rows;
  const recorded=new Set(p.entries.map(item=>item.occurrence).filter(Boolean));
  const charged=new Set(p.purchases.map(item=>item.occurrence).filter(Boolean));
  for(const rule of p.rules){
    for(const [index,version] of rule.versions.entries()){
      if(version.paused)continue;
      const from=[start,version.start,version.effective].sort().at(-1);
      const until=[end,version.end||end,rule.versions[index+1]?addDays(rule.versions[index+1].effective,-1):end].sort()[0];
      if(from>until)continue;
      let dates=[];
      if(version.frequency==='weekly'){
        const first=addDays(from,(7-diff(from,version.start)%7)%7);
        for(let day=first;day<=until;day=addDays(day,7))dates.push(day);
      }else{
        const step={monthly:1,quarterly:3,annual:12}[version.frequency];
        const startMonth=version.start.slice(0,7), currentMonth=from.slice(0,7);
        const [y,m]=currentMonth.split('-').map(Number), [sy,sm]=startMonth.split('-').map(Number);
        const delta=(y-sy)*12+m-sm;
        let month=offsetMonth(startMonth,Math.ceil(delta/step)*step);
        for(;month<=until.slice(0,7);month=offsetMonth(month,step))dates.push(atMonth(month,version.day));
      }
      for(const due of dates.filter(day=>day>=from&&day<=until)){
        const occurrence=rule.id+'|'+due;
        if(!recorded.has(occurrence)&&!charged.has(occurrence))rows.push({...version,id:occurrence,ruleId:rule.id,occurrence,due,date:due,status:version.kind==='income'?'planned':'pending'});
      }
    }
  }
  return rows;
}
export function materialize(p,row,input){
  requireValue(!p.entries.some(item=>item.occurrence===row.occurrence)&&!p.purchases.some(item=>item.occurrence===row.occurrence),'Esta ocorrência já foi registrada.');
  if(input.card){
    const item=savePurchase(p,{...input,count:1,first:''});
    item.occurrence=row.occurrence;return item;
  }
  const item=saveEntry(p,input);
  Object.assign(item,{ruleId:row.ruleId,occurrence:row.occurrence});
  return item;
}
export const reminder=(due,date,days)=>days.includes(diff(due,date))||(due<date&&days.includes(-1));

export function saveDebt(p,input,id){
  requireValue(text(input.name)&&text(input.creditor)&&positive(input.original)&&centsOK(input.opening)&&input.opening>=0&&validDay(input.date)&&validDay(input.due)
    &&input.due>=input.date&&integer(input.count,1,360)&&positive(input.installment),'Informe credor, principal, parcelas e datas válidos.');
  const old=byId(p.debts,id);
  if(old)requireValue(input.opening>=debtPosition(p,old).paid,'O saldo inicial não pode ficar abaixo do principal já pago.');
  const value={...input,id:old?.id||uid(),archived:old?.archived||false};
  if(old)Object.assign(old,value);else p.debts.push(value);
  return old||value;
}
export function debtPosition(p,item){
  const rows=p.entries.filter(row=>row.kind==='debt'&&row.reference===item.id&&settled(row));
  const paid=sum(rows,row=>row.principal),pending=item.opening-paid;
  const installments=Math.min(item.count,Math.ceil(pending/item.installment));
  return {rows,paid,pending,installments};
}
export function payDebt(p,item,{account,paid,principal,charges=0,notes='',entryId=''}){
  requireValue(positive(principal)&&principal<=debtPosition(p,item).pending&&centsOK(charges)&&charges>=0&&paid>=item.date,'Informe um principal até o saldo devedor, encargos e data válidos.');
  if(entryId){
    const entry=byId(p.entries,entryId);
    requireValue(entry?.kind==='expense'&&settled(entry)&&!entry.ruleId&&entry.account===account&&entry.paid===paid&&
      entry.cents===principal+charges,'Escolha uma despesa paga de mesmo valor, conta e data.');
    Object.assign(entry,{kind:'debt',principal,reference:item.id,notes:[entry.notes,text(notes)].filter(Boolean).join(' · ')});
    return entry;
  }
  return cashRecord(p,{kind:'debt',title:'Pagamento · '+item.name,account,paid,cents:principal+charges,principal,reference:item.id,notes:text(notes)});
}
export function debtSchedule(p,item,end){
  const {pending}=debtPosition(p,item);
  let remaining=pending;
  const result=[];
  let offset=0;
  // Principal paid reduces the earliest installments, including advances.
  let covered=item.opening-pending;
  while(remaining>0&&offset<item.count){
    const due=atMonth(offsetMonth(item.due.slice(0,7),offset),Number(item.due.slice(8)));
    if(due>end)break;
    const installment=offset===item.count-1?remaining:Math.min(Math.max(0,item.installment-covered),remaining);
    covered=Math.max(0,covered-item.installment);
    if(installment){result.push({due,cents:installment});remaining-=installment;}
    offset++;
  }
  return result;
}
export function saveBox(p,input,id){
  requireValue(text(input.name)&&positive(input.target)&&(!input.due||validDay(input.due)),'Informe nome, objetivo e prazo válido.');
  if(input.account)activeAccount(p,input.account);
  const old=byId(p.boxes,id);
  requireValue(!old||old.account===input.account||boxBalance(p,id)===0,'Retire a reserva antes de mudar a conta da caixinha.');
  const item={...input,id:old?.id||uid(),archived:old?.archived||false};
  if(old)Object.assign(old,item);else p.boxes.push(item);
  return old||item;
}
export const boxBalance=(p,id,date=today())=>sum(p.reservations.filter(item=>item.box===id&&item.date<=date));
export const reserved=(p,date=today(),account)=>sum(p.boxes.filter(item=>!account||item.account===account),item=>boxBalance(p,item.id,date));
export const assets=(p,date=today())=>sum(p.accounts,item=>balance(p,item.id,date));
export function reserve(p,{box,cents,date,notes='',override=false}){
  const item=byId(p.boxes,box);
  requireValue(item&&!item.archived&&centsOK(cents)&&cents!==0&&validDay(date)&&date<=today(),'Informe caixinha, valor e data válidos.');
  requireValue(boxBalance(p,box,date)+cents>=0&&boxBalance(p,box)+cents>=0,'A retirada supera o valor reservado.');
  const free=item.account?balance(p,item.account,date)-reserved(p,date,item.account):assets(p,date)-reserved(p,date);
  requireValue(cents<=0||cents<=Math.min(free,assets(p,date)-reserved(p,date))||override&&text(notes),'O depósito supera o saldo livre. Informe uma justificativa para autorizar um ajuste.');
  p.reservations.push({id:uid(),box,cents,date,notes:text(notes),override:Boolean(override)});
}
export function moveReserve(p,source,target,cents,date,notes=''){
  requireValue(source!==target&&positive(cents),'Selecione duas caixinhas distintas e informe um valor positivo.');
  reserve(p,{box:source,cents:-cents,date,notes});
  try{reserve(p,{box:target,cents,date,notes});}catch(error){p.reservations.pop();throw error;}
}
export function saveBudget(p,month,cents,repeat){
  requireValue(monthOK(month)&&positive(cents),'Selecione o mês e informe limite positivo.');
  p.budgets=p.budgets.filter(item=>item.month!==month).concat({month,cents,repeat:Boolean(repeat)});
}
export const budgetAt=(p,month)=>p.budgets.slice().sort((a,b)=>b.month.localeCompare(a.month)).find(item=>item.month===month||item.month<month&&item.repeat);
export const daysUntil=(date,now=today())=>date?Math.max(0,diff(date,now)):0;

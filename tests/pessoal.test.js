import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays,today } from '../js/core/utils.js';
import { emptyState } from '../js/core/state.js';
import { createStorage,exportBackup,importBackup,STORAGE_KEY } from '../js/core/storage.js';
import { confirmReceipt,confirmReleases,recordWithdrawal,reverseReceipt } from '../js/modules/ganhos/model.js';
import { changeStatus,saveActivity } from '../js/modules/meuguru/model.js';
import { adjust,advancePurchase,assets,balance,boxBalance,budgetAt,debtPosition,firstInvoice,invoices,linkReceipt,materialize,moveReserve,occurrences,
  payDebt,payInvoice,refundPurchase,reminder,reserve,reserved,saveAccount,saveBox,saveBudget,saveCard,saveDebt,saveEntry,savePurchase,saveRule,splitCents,syncReceipts,transfer } from '../js/modules/pessoal/model.js';
import { calendarRows,csvRows,outlays,overview,personalEvents,projection,searchEntries } from '../js/modules/pessoal/report.js';
import { selectMission } from '../js/modules/dashboard/data.js';

const day=today(),before=addDays(day,-12),month=day.slice(0,7),future=addDays(day,5);
const bank=(state,opening=10000,name='Conta de teste')=>saveAccount(state.personal,{name,institution:'Instituição de teste',type:'wallet',opening,opened:before,color:'#AABBCC'});
const movement=(p,input={})=>saveEntry(p,{title:'Teste',kind:'expense',cents:1000,category:'Alimentação',date:day,due:future,status:'pending',method:'Pix',...input});
const card=(state,account='')=>saveCard(state.personal,{name:'Cartão de teste',institution:'Instituição',limit:100000,close:20,due:27,account,color:'#AABBCC'});
const purchase=(state,item,input={})=>savePurchase(state.personal,{title:'Compra',category:'Faculdade',card:item.id,date:day,cents:12000,count:3,first:month,...input});
function professional(state,value='40',partial=4000){
  const item=saveActivity(state.work,{title:'Relatório',due:before+'T15:00',value,code:'MG1',category:'',priority:'normal',notes:'',link:''},undefined,before+'T08:00');
  changeStatus(state.work,item,'done',{delivered:before+'T15:00',at:before+'T16:00'});
  const released=addDays(before,7)+'T15:00',at=addDays(day,-1)+'T12:00';
  confirmReleases(state.finance,state.work,[{activityId:item.id,cents:item.cents}],released,at);
  const transfer=recordWithdrawal(state.finance,state.work,{at,expected:day,allocations:[{activityId:item.id,cents:item.cents}]},at);
  return {item,transfer,receipt:confirmReceipt(state.finance,transfer,{at:day,cents:partial},day+'T23:59')};
}

test('abertura é posição patrimonial; receitas e despesas pendentes não entram no saldo',()=>{
  const state=emptyState(),account=bank(state),p=state.personal;
  assert.equal(assets(p),10000);
  assert.equal(overview(p,month+'-01',future).income,0);
  for(const status of ['planned','confirmed'])movement(p,{kind:'income',status,category:'Auxílio universitário',account:account.id});
  movement(p,{account:account.id});
  assert.equal(balance(p,account.id),10000);
  movement(p,{kind:'income',status:'settled',category:'Auxílio universitário',account:account.id,paid:day,cents:4000});
  movement(p,{status:'settled',account:account.id,paid:day,cents:1200});
  assert.equal(balance(p,account.id),12800);
  assert.equal(searchEntries(p,{method:'Pix',category:'Alimentação',status:'Pendente',min:900,max:1100}).length,1);
});

test('transferência é neutra no patrimônio, ajuste exige justificativa',()=>{
  const state=emptyState(),a=bank(state),b=bank(state,0,'Segunda');
  const p=state.personal;
  transfer(p,{account:a.id,destination:b.id,cents:1500,paid:day});
  assert.deepEqual([balance(p,a.id),balance(p,b.id),assets(p)],[8500,1500,10000]);
  assert.equal(overview(p,month+'-01',future).income,0);
  assert.equal(overview(p,month+'-01',future).spending,0);
  assert.throws(()=>adjust(p,{account:a.id,cents:-100,paid:day,notes:''}),/justificativa/);
  adjust(p,{account:a.id,cents:-100,paid:day,notes:'Conferência'});
  assert.equal(assets(p),9900);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('recebimento de R$ 40 é idempotente, e estorno retira somente a receita vinculada',()=>{
  const state=emptyState(),a=bank(state),p=state.personal,{receipt}=professional(state);
  assert.equal(balance(p,a.id),10000);
  const link=linkReceipt(p,state.finance,receipt.id,{account:a.id});
  assert.equal(balance(p,a.id),14000);
  assert.equal(linkReceipt(p,state.finance,receipt.id,{account:a.id}),link);
  assert.equal(p.entries.length,1);
  assert.deepEqual(importBackup(exportBackup(state)),state);
  reverseReceipt(state.finance,receipt,'Crédito devolvido',day+'T23:59');syncReceipts(p,state.finance);
  assert.equal(balance(p,a.id),10000);
  assert.equal(p.entries[0].status,'cancelled');
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('conciliação de recebimentos parciais com abertura e receita existente evita duplicar valores',()=>{
  const state=emptyState(),a=bank(state),p=state.personal,{receipt,transfer}=professional(state,'40',1500);
  const manual=movement(p,{kind:'income',status:'settled',category:'MeuGuru',paid:day,cents:1500,account:a.id});
  assert.throws(()=>linkReceipt(p,state.finance,receipt.id,{account:a.id}),/Vincular receita existente/);
  linkReceipt(p,state.finance,receipt.id,{account:a.id,mode:'existing',entryId:manual.id});
  assert.equal(balance(p,a.id),11500);
  const remainder=confirmReceipt(state.finance,transfer,{at:day,cents:2500},day+'T23:59');
  const b=saveAccount(p,{name:'Com saldo original',institution:'Teste',type:'bank',opening:2500,opened:day,color:'#AABBCC'});
  linkReceipt(p,state.finance,remainder.id,{account:b.id,mode:'opening'});
  assert.equal(assets(p),14000);
  assert.equal(p.entries.length,1);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('caixinha de R$ 30 reduz saldo livre e mantém patrimônio de R$ 140, sem despesa',()=>{
  const state=emptyState(),a=bank(state,14000),p=state.personal;
  const box=saveBox(p,{name:'Objetivo',account:a.id,target:8000,due:future,color:'#AABBCC',icon:'O',notes:''});
  const second=saveBox(p,{name:'Outro',account:'',target:5000,due:'',color:'#AABBCC',icon:'',notes:''});
  reserve(p,{box:box.id,cents:3000,date:day});
  const data=overview(p,month+'-01',future);
  assert.deepEqual([data.assets,data.free,data.spending],[14000,11000,0]);
  assert.throws(()=>reserve(p,{box:box.id,cents:12000,date:day}),/saldo livre/);
  moveReserve(p,box.id,second.id,500,day);
  assert.deepEqual([boxBalance(p,box.id),boxBalance(p,second.id),reserved(p)],[2500,500,3000]);
});

test('compra de R$ 120 em três faturas, pagamento parcial e integral sem duplicar consumo',()=>{
  const state=emptyState(),a=bank(state),c=card(state,a.id),p=state.personal;
  const item=purchase(state,c);
  assert.deepEqual(item.parts.map(part=>part.cents),[4000,4000,4000]);
  assert.deepEqual(splitCents(10000,3),[3334,3333,3333]);
  const first=invoices(p)[0];
  payInvoice(p,first.id,{account:a.id,paid:day,principal:1500});
  assert.equal(invoices(p)[0].pending,2500);
  payInvoice(p,first.id,{account:a.id,paid:day,principal:2500});
  assert.equal(balance(p,a.id),6000);
  assert.equal(overview(p,month+'-01',future).cashOut,4000);
  assert.equal(overview(p,month+'-01',future).spending,4000);
  assert.throws(()=>purchase(state,c,{title:'Outra'}),/já|pagamento/);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('fechamento, virada do ano, vencimento bissexto, antecipação e estorno',()=>{
  assert.equal(firstInvoice({close:20,due:7},'2026-12-20'),'2027-01');
  assert.equal(firstInvoice({close:20,due:7},'2026-12-21'),'2027-02');
  const state=emptyState(),p=state.personal,a=bank(state);
  const c=saveCard(p,{name:'C',institution:'I',limit:9000,close:21,due:31,account:a.id,color:'#AABBCC'});
  const item=purchase(state,c,{date:'2028-02-01',first:'2028-02',cents:10000});
  assert.equal(invoices(p)[0].due,'2028-02-29');
  advancePurchase(p,item,'2028-02');
  assert.equal(invoices(p)[0].total,10000);
  const older=purchase(state,c,{date:addDays(day,-1),first:month,cents:2000,count:1});
  refundPurchase(p,older,month,500,'Devolução',day);
  assert.equal(invoices(p).find(item=>item.month===month).total,1500);
});

test('orçamento mensal usa competência e prevê compromissos recorrentes',()=>{
  const state=emptyState(),p=state.personal,c=card(state);
  saveBudget(p,month,11000,true);
  assert.equal(budgetAt(p,'2090-01').cents,11000);
  movement(p,{cents:2000});
  purchase(state,c,{cents:12000});
  assert.equal(overview(p,month+'-01',future).used,6000);
  assert.equal(outlays(p,month+'-01',future).length,2);
});

test('recorrências são determinísticas, guardam exceções, versões e lembretes',()=>{
  const p=emptyState().personal;
  const input={kind:'expense',title:'Assinatura',category:'Assinaturas de IA',cents:2500,frequency:'monthly',start:'2026-12-01',end:'',day:31,
    account:'',card:'',paused:false,method:'Pix',notes:''};
  const rule=saveRule(p,input);
  const [dec,jan,feb]=occurrences(p,'2026-12-01','2027-02-28');
  assert.deepEqual([dec.due,jan.due,feb.due],['2026-12-31','2027-01-31','2027-02-28']);
  materialize(p,jan,{...jan,cents:2000});
  assert.throws(()=>materialize(p,jan,jan),/já foi registrada/);
  saveRule(p,{...input,cents:3000},rule.id,'2027-02-01');
  assert.deepEqual(occurrences(p,'2026-12-01','2027-02-28').map(item=>item.cents),[2500,3000]);
  assert.equal(reminder('2027-02-28','2027-02-25',[3]),true);
  assert.equal(reminder('2027-02-28','2027-03-01',[-1]),true);
});

test('dívida separa principal de juros e projeta o restante',()=>{
  const state=emptyState(),p=state.personal,a=bank(state,80000);
  const debt=saveDebt(p,{name:'Dívida',creditor:'Credor',original:50000,opening:40000,date:day,due:future,count:4,installment:10000,interest:'',notes:''});
  payDebt(p,debt,{account:a.id,paid:day,principal:12000,charges:1500});
  assert.equal(debtPosition(p,debt).pending,28000);
  assert.equal(balance(p,a.id),66500);
  assert.equal(overview(p,month+'-01',future).cashOut,13500);
  assert.equal(projection(p,addDays(future,40)).amount,58500);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('vincular despesa paga à dívida preserva o caixa e reduz o principal uma vez',()=>{
  const state=emptyState(),p=state.personal,a=bank(state,80000);
  const debt=saveDebt(p,{name:'Dívida',creditor:'Credor',original:50000,opening:40000,date:day,due:future,count:4,installment:10000,interest:'',notes:''});
  const expense=movement(p,{account:a.id,status:'settled',paid:day,cents:11000});
  const payment={account:a.id,paid:day,principal:10000,charges:1000,entryId:expense.id};
  assert.throws(()=>payDebt(p,debt,{...payment,charges:900}),/mesmo valor/);
  payDebt(p,debt,payment);
  assert.throws(()=>payDebt(p,debt,payment),/despesa paga/);
  assert.equal(debtPosition(p,debt).pending,30000);
  assert.equal(balance(p,a.id),69000);
  assert.equal(p.entries.length,1);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('projeção conserva R$ 100 após conta de R$ 100 e exclui R$ 300 profissionais ainda não liberados',()=>{
  const state=emptyState(),p=state.personal;
  bank(state,20000);
  const work=saveActivity(state.work,{title:'Entrega',due:future+'T15:00',value:'300',code:'',category:'',priority:'normal',notes:'',link:''},undefined,day+'T08:00');
  changeStatus(state.work,work,'done',{delivered:day+'T10:00',at:day+'T11:00'});
  movement(p,{cents:10000});
  movement(p,{kind:'income',category:'Outras receitas',status:'planned',cents:10000});
  assert.equal(projection(p,future).amount,10000);
  movement(p,{kind:'income',category:'Outras receitas',status:'confirmed',cents:2000});
  assert.equal(projection(p,future).amount,12000);
  assert.equal(calendarRows(p,day,future).length,3);
  assert.equal(selectMission(personalEvents(p,day,future,day),day),null);
});

test('migração, backup, falha de armazenamento e CSV preservam a integridade',()=>{
  const old=emptyState();old.v=5;delete old.personal;old.settings.uniGoal=88;
  const {receipt}=professional(old);
  let raw=JSON.stringify(old),reject=false;
  const storage=createStorage({getItem:key=>key===STORAGE_KEY?raw:null,setItem:(_,value)=>{if(reject)throw Error('falha simulada');raw=value;}});
  const state=storage.load();
  const a=bank(state);
  linkReceipt(state.personal,state.finance,receipt.id,{account:a.id});
  reject=true;assert.throws(()=>storage.save(state),/simulada/);
  assert.equal(storage.load().personal.accounts.length,0);
  reject=false;storage.save(state);
  assert.deepEqual(importBackup(exportBackup(state)),state);
  assert.equal(emptyState().personal.entries.length,0);
  assert.equal(state.settings.uniGoal,88);
  const bad=structuredClone(state);
  bad.personal.links.push({...bad.personal.links[0]});
  assert.throws(()=>exportBackup(bad),/registros inválidos/);
  assert.match(csvRows(['Campo'],[['=1+1']]),/"'=1\+1"/);
});

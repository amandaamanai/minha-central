import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../js/core/state.js';
import { createStorage, importBackup, exportBackup, STORAGE_KEY } from '../js/core/storage.js';
import { saveActivity, changeStatus, correction, releaseDate } from '../js/modules/meuguru/model.js';
import { selectMission } from '../js/modules/dashboard/data.js';
import { activityBalance, adjustForecast, cancelWithdrawal, confirmReceipt, confirmReleases, confirmedReceiptEntries, recordDivergence, recordWithdrawal, reverseReceipt, reverseRelease, saveGoals, withdrawalBalance } from '../js/modules/ganhos/model.js';
import { financeAgenda, goalProgress, ledger, queryLedger, series, totals } from '../js/modules/ganhos/report.js';

const created='2026-12-28T10:00', delivered='2026-12-29T15:00', released='2027-01-05T15:00', requested='2027-01-06T12:00', now='2027-01-07T15:00';
const add = (state, value='40,00', title='Atividade') => {
  const item=saveActivity(state.work,{title,value,due:'2026-12-30T16:00',code:'MG-001',category:'',priority:'normal',notes:'',link:''},undefined,created);
  changeStatus(state.work,item,'done',{delivered,at:delivered});
  return item;
};
const release = (state,item,cents=item.cents,reason='') =>
  confirmReleases(state.finance,state.work,[{activityId:item.id,cents,reason}],released,now)[0];
const withdraw = (state,...allocations) =>
  recordWithdrawal(state.finance,state.work,{at:requested,expected:'2027-01-06',allocations},now);
const receive = (state,item,cents,notes='') =>
  confirmReceipt(state.finance,item,{at:'2027-01-06',cents,notes},now);
const line = (activity,cents) => ({activityId:activity.id,cents});

test('atividade de R$ 40,00: dois saques, recebimentos de R$ 15,00 e R$ 25,00 e totais sem duplicidade',()=>{
  const state=emptyState(),f=state.finance,item=add(state);
  assert.equal(item.release,released);
  assert.equal(activityBalance(f,item,now).status,'Liberação prevista atingida');
  assert.equal(totals(state.work,f,'2027-01-01','2027-01-31',now).available,0);
  release(state,item);
  const first=withdraw(state,line(item,1500));
  receive(state,first,1500);
  assert.equal(activityBalance(f,item,now).available,2500);
  const last=withdraw(state,line(item,2500));
  receive(state,last,2500);
  assert.equal(activityBalance(f,item,now).status,'Recebido');
  const dec=totals(state.work,f,'2026-12-01','2026-12-31',now);
  const jan=totals(state.work,f,'2027-01-01','2027-01-31',now);
  assert.deepEqual([dec.produced,dec.received,jan.produced,jan.received,jan.available,jan.pending],[4000,0,0,4000,0,0]);
  assert.equal(new Set(confirmedReceiptEntries(f).map(item=>item.sourceId)).size,2);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('soma sete dias corridos na virada do ano e em fevereiro bissexto',()=>{
  assert.equal(releaseDate('2026-12-28T15:30'),'2027-01-04T15:30');
  assert.equal(releaseDate('2028-02-25T08:05'),'2028-03-03T08:05');
});

test('confirma liberações em lote, exige motivo de divergência e rejeita duplicidade',()=>{
  const state=emptyState(),first=add(state),last=add(state,'22,00');
  const entries=[line(first,3900),line(last,2200)];
  assert.throws(()=>confirmReleases(state.finance,state.work,entries,released,now),/Justifique/);
  assert.equal(state.finance.releases.length,0);
  confirmReleases(state.finance,state.work,[{...entries[0],reason:'Ajuste confirmado'},entries[1]],released,now);
  assert.equal(first.cents,4000);
  assert.equal(activityBalance(state.finance,first,now).available,3900);
  assert.throws(()=>release(state,first),/sem confirmação/);
  recordDivergence(state.finance,last,'Prazo divergente',false,now);
  assert.equal(activityBalance(state.finance,last,now).status,'Em divergência');
  recordDivergence(state.finance,last,'Resolvida na plataforma',true,now);
  assert.equal(activityBalance(state.finance,last,now).status,'Disponível para saque');
});

test('saque agrupado, recebimento parcial, cancelamento e estorno preservam os saldos',()=>{
  const state=emptyState(),f=state.finance,a=add(state),b=add(state,'10,00');
  release(state,a); release(state,b);
  assert.throws(()=>withdraw(state,line(a,4001)),/saldo disponível/);
  const request=withdraw(state,line(a,1500),line(b,1000));
  const paid=receive(state,request,1000);
  assert.deepEqual(withdrawalBalance(f,request),{received:1000,pending:1500,cancelled:0});
  assert.throws(()=>reverseRelease(f,f.releases[0],'Revisão',now),/vínculos/);
  cancelWithdrawal(f,request,'Saldo não processado',now);
  assert.deepEqual(withdrawalBalance(f,request),{received:1000,pending:0,cancelled:1500});
  assert.equal(activityBalance(f,a,now).available,3000);
  assert.equal(activityBalance(f,b,now).available,1000);
  reverseReceipt(f,paid,'Transferência devolvida',now);
  assert.equal(activityBalance(f,a,now).available,4000);
  reverseRelease(f,f.releases[0],'Protocolo cancelado',now);
  assert.equal(activityBalance(f,a,now).status,'Liberação estornada');
  assert.equal(confirmedReceiptEntries(f).length,0);
  assert.equal(ledger(state.work,f,now).filter(item=>item.type.startsWith('reverse-')||item.type==='cancel').length,3);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('recebimento divergente registra valor real e vincula apenas o saldo solicitado',()=>{
  const state=emptyState(),f=state.finance,item=add(state);
  release(state,item);
  const request=withdraw(state,line(item,1500));
  assert.throws(()=>receive(state,request,1700),/Justifique/);
  const receipt=receive(state,request,1700,'Crédito de R$ 2,00 a conferir');
  assert.equal(receipt.applied,1500);
  const result=totals(state.work,f,'2027-01-01','2027-01-31',now);
  assert.deepEqual([result.received,result.available,result.pending,result.divergent],[1700,2500,0,1]);
  assert.equal(ledger(state.work,f,now).find(item=>item.id===receipt.id).status,'Em divergência');
});

test('correções não duplicam produção e vínculos bloqueiam alteração financeira ou exclusão',()=>{
  const state=emptyState(),item=add(state);
  release(state,item);
  correction(state.work,item,{description:'Ajustar',requested:delivered,due:'2027-01-07T15:00',status:'open',done:'',notes:''},undefined,now);
  assert.equal(totals(state.work,state.finance,'2026-12-01','2026-12-31',now).produced,4000);
  const edited=structuredClone(state);
  edited.work.activities[0].cents=8000;
  assert.throws(()=>exportBackup(edited),/vínculo financeiro/);
  const reopened=structuredClone(state);
  changeStatus(reopened.work,reopened.work.activities[0],'todo',{confirmed:true,at:now});
  assert.throws(()=>exportBackup(reopened),/vínculo financeiro/);
  const deleted=structuredClone(state);
  deleted.work.activities=[];
  deleted.work.history=[];
  deleted.work.corrections=[];
  assert.throws(()=>exportBackup(deleted),/vínculo financeiro/);
});

test('períodos, calendário, ajuste de previsão e filtros mantêm etapas separadas',()=>{
  const state=emptyState(),item=add(state),f=state.finance;
  adjustForecast(f,item,'2027-01-08T15:00','Calendário revisado',now);
  f.preferences.agenda=['forecast'];
  const [event]=financeAgenda(state.work,f,now);
  assert.equal(event.date,'2027-01-08');
  assert.equal(selectMission([event],'2027-01-08'),null);
  const rows=ledger(state.work,f,now);
  assert.equal(queryLedger(rows,{query:'mg-001',type:'forecast',start:'2027-01-01',end:'2027-01-31',min:3000}).length,1);
  assert.equal(queryLedger(rows,{type:'delivery',start:'2027-01-01'}).length,0);
  const output=series(state.work,f,'2026-12-01','2026-12-31');
  assert.deepEqual(output.daily,[['2026-12-29',4000]]);
  assert.deepEqual(output.weekly,[['2026-12-28',4000]]);
});

test('metas por mês guardam dias de trabalho e tratam período encerrado ou sem dias',()=>{
  const state=emptyState(),f=state.finance; add(state);
  saveGoals(f,'2026-12',{daily:1000,weekly:3000,monthly:10000,receipt:0},[2,3,4]);
  saveGoals(f,'2027-01',{daily:0,weekly:0,monthly:8000,receipt:5000},[]);
  const december=goalProgress(state.work,f,f.goals[0],'2026-12-29','2026-12-29','monthly');
  assert.deepEqual([december.actual,december.remaining,december.percent,december.available,december.average],[4000,6000,40,3,2000]);
  assert.equal(goalProgress(state.work,f,f.goals[0],'2026-12-29','2027-01-01','monthly').average,null);
  assert.equal(goalProgress(state.work,f,f.goals[1],'2027-01-06','2027-01-06','receipt').average,null);
});

test('migra fase 03 sem confirmar liberação e salva o livro de forma atômica',()=>{
  const old=emptyState(); add(old); old.settings.uniGoal=97; old.v=4; delete old.finance;
  let raw=JSON.stringify(old), fail=false;
  const store=createStorage({getItem:key=>key===STORAGE_KEY?raw:null,setItem:(_,value)=>{if(fail)throw new Error('Falha');raw=value;}});
  const state=store.load();
  assert.equal(JSON.parse(raw).v,4);
  assert.equal(state.v,5);
  assert.equal(state.work.activities[0].release,released);
  assert.equal(state.finance.releases.length,0);
  assert.equal(state.settings.uniGoal,97);
  const demo=emptyState(); demo.demo=true;
  assert.equal(demo.finance.releases.length,0);
  release(state,state.work.activities[0]);
  fail=true;
  assert.throws(()=>store.save(state),/Falha/);
  assert.equal(store.load().finance.releases.length,0);
  fail=false; store.save(state);
  assert.deepEqual(store.load(),state);
});

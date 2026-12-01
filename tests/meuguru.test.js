import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../js/core/state.js';
import { createStorage, exportBackup, importBackup, STORAGE_KEY } from '../js/core/storage.js';
import { archiveActivity, changeStatus, correction, emptyWork, releaseDate, reviseRelease, saveAccount, saveActivity, toCents, urgency } from '../js/modules/meuguru/model.js';
import { csv, filterActivities, report, workEvents } from '../js/modules/meuguru/report.js';
import { selectMission } from '../js/modules/dashboard/data.js';
import { dateInput, monthLabel, parseDateInput } from '../js/modules/meuguru/dates.js';

const start = '2026-12-01T09:00';
const due = '2026-12-06T12:00';
const delivered = '2026-12-02T15:00';
const input = extra => ({ title:'Relatório técnico',due,value:'125,35',code:'M-001',category:'preset-0',priority:'normal',notes:'',link:'', ...extra });

test('cadastra, edita e valida prazos, valores e links',()=>{
  const work=emptyWork();
  const item=saveActivity(work,input(),undefined,start);
  assert.equal(item.cents,12535);
  assert.equal(item.created,start);
  assert.equal(item.status,'todo');
  assert.equal(saveActivity(work,input({title:'Outro título'}),item.id,start),item);
  assert.equal(work.history.length,2);
  assert.throws(()=>saveActivity(work,input({value:'-1'}),undefined,start));
  assert.throws(()=>saveActivity(work,input({due:'2026-02-30T15:00'}),undefined,start));
  assert.throws(()=>saveActivity(work,input({link:'javascript:alert(0)'}),undefined,start));
  assert.equal(toCents('0.07'),7);
});

test('registra o início e a entrega efetiva, preserva histórico ao reabrir',()=>{
  const work=emptyWork(),item=saveActivity(work,input(),undefined,start);
  changeStatus(work,item,'doing',{at:start});
  assert.equal(item.started,start);
  assert.throws(()=>changeStatus(work,item,'done',{delivered:'2026-11-30T12:00',at:delivered}));
  changeStatus(work,item,'done',{delivered,at:delivered});
  assert.equal(item.delivered,delivered);
  assert.equal(item.release,'2026-12-09T15:00');
  assert.throws(()=>changeStatus(work,item,'todo',{at:delivered}));
  changeStatus(work,item,'todo',{at:delivered,confirmed:true});
  assert.equal(item.release,'');
  assert.equal(item.delivered,'');
  assert.ok(work.history.some(entry=>entry.details.includes(delivered)));
  assert.equal(report(work,'2026-12',new Date(delivered)).total,0);
});

test('soma sete dias corridos preservando horário em viradas de mês e ano',()=>{
  assert.equal(releaseDate('2026-12-28T15:30'),'2027-01-04T15:30');
  assert.equal(releaseDate('2028-02-25T15:30'),'2028-03-03T15:30');
  assert.equal(releaseDate('2026-12-01T15:00'),'2026-12-08T15:00');
});

test('combina filtros e preserva associações a contas desativadas',()=>{
  const work=emptyWork();
  const a=saveAccount(work,{email:'first@example.test',toolId:'preset-0',nickname:'',notes:'',active:true});
  const b=saveAccount(work,{email:'second@example.test',toolId:'preset-0',nickname:'',notes:'',active:true});
  const item=saveActivity(work,input({accountIds:[a.id,b.id],toolIds:['preset-1']}),undefined,start);
  saveActivity(work,input({title:'Outro',category:'preset-1'}),undefined,start);
  a.active=false;
  assert.deepEqual(item.accountIds,[a.id,b.id]);
  assert.deepEqual(filterActivities(work,{title:'relatorio',code:'001',email:'first@',category:'preset-0',tool:'preset-1',priority:'normal',min:'120',max:'130',period:'2026-12'}),[item]);
  assert.throws(()=>saveActivity(work,input({accountIds:[a.id]}),undefined,start));
  assert.equal(saveActivity(work,input({accountIds:[a.id,b.id]}),item.id,start),item);
  archiveActivity(work,item,start);
  assert.equal(filterActivities(work,{active:true,email:'first@'}).length,0);
  assert.deepEqual(filterActivities(work,{history:true,email:'first@'}),[item]);
});

test('agrega entrega uma vez, separa previsão atingida e mantém correções na agenda',()=>{
  const work=emptyWork(),item=saveActivity(work,input(),undefined,start);
  saveActivity(work,input({title:'Outra',value:'25'}),undefined,start);
  changeStatus(work,item,'done',{delivered,at:delivered});
  const request={description:'Ajustar gráfico',requested:delivered,due:'2026-12-04T12:00',status:'open',done:'',notes:''};
  const fix=correction(work,item,request,undefined,delivered);
  const now = new Date('2026-12-03T11:00');
  const data=report(work,'2026-12',now);
  assert.deepEqual([data.count,data.total,data.average,data.forecast,data.waiting,data.reached,data.pendingCorrections],[1,12535,12535,2500,12535,0,1]);
  const events=workEvents(work);
  assert.equal(events.length,3);
  assert.equal(selectMission(events,'2026-12-03').id,fix.id);
  assert.equal(item.release,'2026-12-09T15:00');
  reviseRelease(work,item,'2026-12-10T15:00',delivered);
  correction(work,item,{...request,status:'done',done:'2026-12-03T11:00'},fix.id,'2026-12-03T11:00');
  assert.equal(item.delivered,delivered);
  assert.equal(report(work,'2026-12',new Date('2026-12-10T15:00')).reached,12535);
  assert.equal(report(work,'2026-12',new Date('2026-12-10T15:00')).pendingCorrections,0);
});

test('mostra alertas locais e exporta CSV em português sem fórmulas executáveis',()=>{
  const work=emptyWork(),item=saveActivity(work,input({title:'=Relatório técnico'}),undefined,start);
  assert.equal(urgency(item,work.preferences,new Date('2026-12-06T06:00')).level,'attention');
  assert.equal(urgency(item,work.preferences,new Date('2026-12-06T06:01')).level,'urgent');
  assert.equal(urgency(item,work.preferences,new Date('2026-12-05T12:00')).level,'attention');
  assert.equal(urgency(item,work.preferences,new Date(due)).level,'late');
  const result=csv(work,[item]);
  assert.ok(result.includes('"06/12/2026 12:00"'));
  assert.ok(result.startsWith('\uFEFF'));
  assert.ok(result.includes('"' + "'" + '=Relatório técnico"'));
  assert.ok(result.includes('"125,35"'));
});

test('migra o esquema 3, salva registros profissionais e valida o backup',()=>{
  const old=emptyState();
  delete old.work;
  old.v=3;
  old.settings.uniGoal=87;
  let raw=JSON.stringify(old);
  const storage=createStorage({getItem:key=>key===STORAGE_KEY?raw:null,setItem:(_,value)=>{raw=value;}});
  const state=storage.load();
  assert.equal(state.settings.uniGoal,87);
  assert.deepEqual(state.work,emptyWork());
  assert.equal(JSON.parse(raw).v,3);
  saveActivity(state.work,input(),undefined,start);
  storage.save(state);
  assert.deepEqual(storage.load(),state);
  assert.deepEqual(importBackup(exportBackup(state)),state);
  const damaged=structuredClone(state);
  damaged.work.activities[0].accountIds.push('missing');
  assert.throws(()=>importBackup(JSON.stringify(damaged)),/MeuGuru/);
});

test('pesquisa título ou código sem perder filtros e oculta entregas anteriores só quando solicitado',()=>{
  const work=emptyWork();
  const first=saveActivity(work,input({title:'Árvore de exemplo',code:'MG-101'}),undefined,start);
  const second=saveActivity(work,input({title:'Estudo de exemplo',code:'MG-102'}),undefined,start);
  changeStatus(work,first,'done',{delivered,at:delivered});
  assert.deepEqual(filterActivities(work,{query:'arvore',status:'done'}),[first]);
  assert.deepEqual(filterActivities(work,{query:'mg-102',status:'todo'}),[second]);
  assert.equal(filterActivities(work,{hideOlderDone:'2026-12-03'}).length,1);
  assert.equal(filterActivities(work,{hideOlderDone:'2026-12-02'}).length,2);
  assert.equal(filterActivities(work,{history:true}).length,2);
  const old=emptyState();
  delete old.work.preferences.hideOlderDone;
  assert.equal(importBackup(JSON.stringify(old)).work.preferences.hideOlderDone,false);
});

test('exibe e valida datas brasileiras, horário de 24 horas e mês em português',()=>{
  assert.equal(dateInput('2026-12-02T15:05'),'02/12/2026 15:05');
  assert.equal(parseDateInput('02/12/2026 15:05'),'2026-12-02T15:05');
  assert.equal(monthLabel('2026-12'),'dezembro de 2026');
  assert.throws(()=>parseDateInput('31/02/2026 15:05'),/DD\/MM/);
  assert.throws(()=>parseDateInput('02/12/2026 24:00'),/24 horas/);
});

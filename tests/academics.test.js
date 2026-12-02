import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState} from '../js/core/state.js';
import {exportBackup,importBackup,createStorage,STORAGE_KEY} from '../js/core/storage.js';
import {academicAgenda,attendanceReport,classesBetween,gradeReport,nextExam} from '../js/modules/universidade/academic.js';
import {distributeTopics} from '../js/modules/universidade/planning.js';
import {defaultDashboard,visibleCards} from '../js/modules/dashboard/preferences.js';

const subject={id:'calc',area:'uni',name:'Cálculo',color:'#abcdef',exam:'2026-12-11',links:[],topics:[{id:'limites',name:'Limites',studied:null,rev:null}]};
const semester={id:'periodo',name:'2026.2',start:'2026-11-30',end:'2026-12-12',course:'',institution:'',notes:'',closed:false};
const lesson={id:'seg',subject:'calc',weekday:1,start:'08:00',end:'10:00',room:'Sala A',type:'Teórica',from:'2026-11-01',to:'2026-12-31'};
const assessment=(id,score,weight=1,date='2026-12-11')=>({id,subject:'calc',title:id,type:'Prova',date,time:'',weight,max:10,score,topics:['limites'],notes:'',status:score===null?'Agendada':'Realizada'});
function academicState(){
  const state=emptyState();
  state.subjects.push({...subject,semesterId:semester.id});
  state.academics.semesters.push({...semester});
  state.academics.active=semester.id;
  return state;
}

test('migra a fase financeira, preserva disciplinas sem semestre e recupera painel anterior',()=>{
  const state=emptyState();state.v=6;state.subjects.push(subject);
  state.dashboard=defaultDashboard('complete');
  const restored=importBackup(JSON.stringify(state));
  assert.deepEqual(restored.subjects,state.subjects);
  assert.equal(restored.academics.assessments[0].date,subject.exam);
  assert.equal(restored.academics.active,'');
  assert.deepEqual(restored.personal,state.personal);
  assert.deepEqual(restored.finance,state.finance);
  assert.deepEqual(restored.previousDashboard,state.dashboard);
  assert.deepEqual(visibleCards(restored.dashboard,'indicators').map(item=>item.id),['uni','con']);
});

test('encerra e reabre semestre preservando suas disciplinas e avaliações',()=>{
  const state=academicState(),a=state.academics;
  a.assessments.push(assessment('Prova',8));
  assert.equal(importBackup(exportBackup(state)).academics.active,semester.id);
  a.semesters[0].closed=true;
  assert.throws(()=>exportBackup(state),/Semestre ativo/);
  a.active='';
  const restored=importBackup(exportBackup(state));
  assert.deepEqual(restored.subjects,state.subjects);
  assert.deepEqual(restored.academics.assessments,a.assessments);
  a.semesters[0].closed=false;a.active=semester.id;
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('aulas respeitam vigência, permitem remarcação e pulam feriado',()=>{
  const state=academicState(),a=state.academics;
  a.lessons.push(lesson,{...lesson,id:'extra',start:'09:00',end:'11:00'});
  assert.equal(classesBetween(state,'2026-11-01','2026-12-31').length,4);
  a.exceptions.push({id:'feriado',lesson:'',date:'2026-11-30',action:'cancel',alternate:'',start:'',end:'',reason:'Feriado'});
  a.exceptions.push({id:'troca',lesson:lesson.id,date:'2026-12-07',action:'move',alternate:'2026-12-08',start:'13:30',end:'15:15',reason:'Mudança'});
  const classes=classesBetween(state,'2026-11-01','2026-12-31');
  assert.deepEqual(classes.map(item=>[item.date,item.time]),[['2026-12-07','09:00'],['2026-12-08','13:30']]);
  assert.equal(academicAgenda(state,'2026-12-08','2026-12-08').filter(item=>item.kind==='lesson').length,1);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('provas compartilham conteúdos, usam a próxima data e preservam avaliações realizadas',()=>{
  const state=academicState(),a=state.academics;
  a.assessments.push(assessment('realizada',8,1,'2026-12-01'),assessment('proxima',null),assessment('outra',null,1,'2026-12-12'));
  assert.equal(nextExam(a,state.subjects[0],'2026-12-02'),'2026-12-11');
  assert.deepEqual(academicAgenda(state,'2026-12-01','2026-12-12').map(item=>item.done),[true,false,false]);
  assert.deepEqual(importBackup(exportBackup(state)),state);
});

test('médias distinguem notas ausentes de zero e calculam nota necessária',()=>{
  const exam=assessment('p2',null,3),rows=[assessment('p1',8),exam];
  const report=gradeReport(rows,{method:'weighted',minimum:7},{p2:6});
  assert.equal(report.partial,8);
  assert.equal(report.estimated,6.5);
  assert.equal(report.definitive,null);
  assert.equal(report.needed,20/3);
  assert.equal(gradeReport([rows[0],{...exam,score:6}],{method:'mean',minimum:7}).definitive,7);
  assert.equal(gradeReport([{...rows[0],score:0},{...exam,max:3}],{method:'sum',minimum:7}).impossible,true);
});

test('frequência de 75% em 60 horas limita faltas a 15 horas',()=>{
  const rows=[{status:'Presente',duration:8},{status:'Ausente',duration:2},{status:'Não registrada',duration:3},
    {status:'Aula cancelada',duration:4},{status:'Parcialmente presente',duration:2,present:1},{status:'Justificada',duration:2}];
  const report=attendanceReport(rows,{hours:60,frequency:75,justification:'Abono'});
  assert.equal(report.held,12);
  assert.equal(report.missed,3);
  assert.equal(report.limit,15);
  assert.equal(report.allowed,12);
  assert.equal(report.projected,95);
  assert.equal(attendanceReport(rows,{hours:60,frequency:75,justification:'Ausência'}).missed,5);
});

test('plano respeita capacidade e reserva dias para revisão',()=>{
  const s={...subject,exam:'2026-12-05',topics:Array.from({length:4},(_,i)=>({id:'t'+i,estimate:30}))};
  const plan=distributeTopics([s],'2026-12-01',{limit:45,lessons:[{date:'2026-12-01',time:'08:00',finish:'09:00'}]});
  assert.deepEqual(Object.keys(plan),['2026-12-02']);
  assert.equal(plan.overload,3);
});

test('ciclo adaptativo preserva os minutos e usa amostra mínima de questões',async()=>{
  const {allocateCycle,cycleWeights}=await import('../js/modules/concurso/cycle.js');
  const subjects=[{id:'a',weight:3,topics:[]},{id:'b',weight:3,topics:[]}];
  const data=[{subj:'a',total:9,correct:0},{subj:'b',total:20,correct:10}];
  assert.deepEqual(cycleWeights(subjects,data,[],false),[3,3]);
  const allocation=allocateCycle(cycleWeights(subjects,data,[],true),101);
  assert.equal(allocation.reduce((sum,item)=>sum+item,0),101);
  assert.ok(allocation[1]>allocation[0]);
});

test('simulação de prova final normaliza a escala da avaliação sem gravar notas',()=>{
  const final={...assessment('final',null),max:100,type:'Prova final'};
  const profile={method:'final',minimum:7,finalWeight:50};
  const result=gradeReport([assessment('normal',6),final],profile,{final:80});
  assert.equal(result.estimated,7);
  assert.equal(result.needed,8);
  assert.equal(final.score,null);
});

test('rejeita intervalo invertido com diagnóstico e preserva os registros armazenados',()=>{
  const state=emptyState();
  const store=new Map();
  const storage=createStorage({getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)});
  storage.load();
  storage.save(state);
  const initial=store.get(STORAGE_KEY);
  const next=structuredClone(state);
  const {closed,id,name,start,end}=semester;
  next.academics.semesters.push({closed,id,name,start:end,end:start,course:'',institution:'',notes:''});
  assert.throws(()=>storage.save(next),/Semestre 2026\.2: a data de encerramento deve ser igual ou posterior/);
  assert.equal(store.get(STORAGE_KEY),initial);
  next.academics.semesters[0].start=start;
  next.academics.semesters[0].end=end;
  storage.save(next);
  assert.deepEqual(storage.load().academics.semesters,next.academics.semesters);
});

test('validação distingue data inválida, identificador duplicado e disciplina ausente',()=>{
  const state=academicState();
  state.academics.semesters[0].start='2026-02-29';
  assert.throws(()=>exportBackup(state),/Semestre 2026\.2: confira início/);
  state.academics.semesters[0].start='2028-02-29';
  state.academics.semesters[0].end='2028-02-29';
  state.academics.semesters.push({...state.academics.semesters[0]});
  assert.throws(()=>exportBackup(state),/identificador duplicado/);
  state.academics.semesters.pop();
  state.academics.lessons.push({...lesson,subject:'inexistente'});
  assert.throws(()=>exportBackup(state),/Horário seg: confira disciplina vinculada/);
});

test('migração do esquema 6 preserva vínculo histórico e prova com identificador longo',()=>{
  const state=emptyState();
  state.v=6;
  state.subjects.push({...subject,id:'a'.repeat(128),semesterId:'periodo-antigo'});
  const raw=JSON.stringify(state);
  const store=new Map([[STORAGE_KEY,raw]]);
  const storage=createStorage({getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)});
  const migrated=storage.load();
  assert.equal(store.get(STORAGE_KEY),raw);
  assert.equal(migrated.subjects[0].semesterId,undefined);
  assert.equal(migrated.subjects[0].legacySemesterId,'periodo-antigo');
  assert.equal(migrated.academics.assessments[0].date,subject.exam);
  assert.equal(migrated.academics.assessments[0].subject,state.subjects[0].id);
  migrated.academics.semesters.push(semester);
  migrated.subjects[0].semesterId=semester.id;
  storage.save(migrated);
  assert.deepEqual(storage.load(),migrated);
});

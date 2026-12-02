import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState} from '../js/core/state.js';
import {exportBackup,importBackup} from '../js/core/storage.js';
import {emptyRoutine,planRoutine,routineEvents,validateRoutine,conflicts} from '../js/modules/rotina/model.js';
import {emptyLife,habitStats,lifeEvents,validateLife} from '../js/modules/vida/model.js';
import {parseTopics,topicProgress} from '../js/modules/concurso/edital.js';

const day='2026-12-02';
const event={id:'aula',kind:'lesson',date:day,time:'09:00',finish:'10:00'};
const window=(id,start,end,area='uni')=>({id,start,end,area,day:3,label:''});
const habit={id:'leitura',name:'Leitura',category:'',icon:'',color:'#934661',frequency:'days',days:[1,3],
  metric:'duration',target:20,unit:'min',start:'2026-11-30',until:'',pause:'',preferred:'19:00',reminder:'',agenda:true};

test('planejador respeita aulas, pausas, horários atuais, metas, margens e prazos',()=>{
  const routine=emptyRoutine();
  routine.windows.push(window('manha','08:00','11:30'),window('intervalo','10:00','10:20','rest'));
  const tasks=[
    {id:'cedo',area:'uni',title:'Trabalho',duration:40,due:day,deadline:'11:00'},
    {id:'longo',area:'uni',title:'Projeto',duration:50,due:day,deadline:'11:05'}
  ];
  const result=planRoutine(routine,tasks,[event],day,day,{now:day,clock:'08:55',goals:{uni:90}});
  assert.deepEqual(result.suggestions.map(item=>[item.source,item.start,item.end]),[['cedo','10:20','11:00']]);
  assert.deepEqual(result.waiting.map(item=>item.id),['longo']);
  assert.equal(routine.blocks.length,0);
  const block={...result.suggestions[0],kind:'planned',time:'10:20',finish:'11:00'};
  assert.deepEqual(planRoutine(routine,tasks,[event,block],day,day,{now:day,clock:'08:55'}).suggestions,[]);
});

test('série quinzenal permite alterar uma ocorrência e detectar conflitos',()=>{
  const routine=emptyRoutine();
  const base={id:'consulta',title:'Compromisso',area:'life',date:day,start:'09:30',end:'10:30',location:'',notes:'',color:'#934661',
    repeat:'fortnight',days:[],until:'',priority:'Normal',status:'Pendente',reminder:''};
  routine.events.push(base);
  routine.overrides.push({...base,id:'alteracao',series:'consulta',original:'2026-12-16',date:'2026-12-17',repeat:'none'});
  validateRoutine(routine);
  const rows=routineEvents(routine,day,'2026-12-18');
  assert.deepEqual(rows.map(item=>item.date),[day,'2026-12-17']);
  assert.deepEqual([...conflicts([event,...rows])],['aula','consulta-'+day]);
});

test('hábitos ignoram dias não programados e contam registros parciais separadamente',()=>{
  const data=emptyLife();
  data.habits.push(habit);
  data.logs.push({id:'a',habit:habit.id,date:'2026-11-30',value:20},{id:'b',habit:habit.id,date:day,value:15});
  assert.deepEqual(habitStats(data,habit,'2026-11-30','2026-12-06'),{scheduled:2,done:1,current:0,best:1});
  const events=lifeEvents(data,'2026-11-30',day);
  assert.deepEqual(events.map(item=>[item.date,item.done]),[['2026-11-30',true],[day,false]]);
  assert.deepEqual(validateLife(data),data);
  data.logs.push({id:'c',habit:habit.id,date:day,value:20});
  assert.throws(()=>validateLife(data),/treinos e hábitos/);
});

test('backup migra versão 7 e preserva todas as novas coleções na versão 8',()=>{
  const current=emptyState();
  current.settings.displayName='Exemplo';
  current.life.habits.push(habit);
  current.routine.windows.push(window('quarta','08:00','12:00'));
  assert.deepEqual(importBackup(exportBackup(current)),current);
  const legacy={...current,v:7};delete legacy.life;delete legacy.routine;
  const restored=importBackup(JSON.stringify(legacy));
  assert.deepEqual(restored.life,emptyLife());
  assert.deepEqual(restored.personal,legacy.personal);
  assert.deepEqual(restored.academics,legacy.academics);
});

test('importação hierárquica conta apenas folhas no progresso ponderado',()=>{
  let id=0;
  const topics=parseTopics('Sintaxe\n  Concordância\n  Regência\nCrase',()=>String(++id));
  assert.deepEqual(topics.map(item=>item.parent),['','1','1','']);
  topics[0].studied=day;topics[1].studied=day;
  assert.deepEqual(topicProgress(topics,item=>item.id==='2'?2:1),{simple:33,weighted:50});
});

test('sessões preservam a duração do ciclo e sinalizam limites incompatíveis',async()=>{
  const {splitSessions}=await import('../js/modules/concurso/cycle.js');
  assert.deepEqual(splitSessions(125,20,50),[42,42,41]);
  assert.equal(splitSessions(51,35,50),null);
  assert.equal(splitSessions(14,15,60),null);
});

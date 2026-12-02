import {parseTopics,topicTree,topicProgress} from './modules/concurso/edital.js';
import {lifeEvents} from './modules/vida/model.js';
import {createLife,lifeRoutes} from './modules/vida/view.js';
import {routineEvents} from './modules/rotina/model.js';
import {createRoutine,routineRoutes} from './modules/rotina/view.js';
import { academicAgenda, nextExam, migrateAcademics, classesBetween } from './modules/universidade/academic.js';
import { academicRoutes, createAcademic } from './modules/universidade/pages.js';
import { createPersonal, personalRoutes } from './modules/pessoal/controller.js';
import { personalEvents } from './modules/pessoal/report.js';
import { syncReceipts } from './modules/pessoal/model.js';
import { migrate } from './core/migrations.js';
import { createFinance } from './modules/ganhos/controller.js';
import { financeAgenda } from './modules/ganhos/report.js';
import { createWork, workRoutes } from './modules/meuguru/controller.js';
import { workEvents } from './modules/meuguru/report.js';
import { allRoutes, childFor, groupFor, navigationDirectory, renderNavigation } from './components/navigation.js';
import { academicEvents, selectDate } from './modules/dashboard/data.js';
import { dashboardView, eventDetails } from './modules/dashboard/view.js';
import { openCustomizer } from './modules/dashboard/customize.js';
import { futurePages, futureView } from './modules/dashboard/future.js';
import { createView as configuracoesView } from './modules/configuracoes/view.js';
import { createView as conquistasView } from './modules/conquistas/view.js';
import { createView as progressoView } from './modules/progresso/view.js';
import { createView as calendarioView } from './modules/calendario/view.js';
import { emptyState } from './core/state.js';
import { createStorage, exportBackup, importBackup } from './core/storage.js';
import { createRouter } from './core/router.js';
import { uid, esc, pad, ymd, parse, today, addDays, diff, fmt, fmtFull, rel, safeUrl, hm, pct } from './core/utils.js';
import { icon } from './components/icons.js';
import { modal, confirmBox } from './components/dialog.js';
import { capReview, scheduleReview, reviewDate, reviewIsDue } from './modules/revisoes/schedule.js';
import { allocateCycle, cycleWeights, splitSessions } from './modules/concurso/cycle.js';
import { distributeTopics, studyDays } from './modules/universidade/planning.js';
import { gradeSum, attendance } from './modules/universidade/records.js';

const PERIODS=[['manha','Manhã'],['tarde','Tarde'],['noite','Noite']];
const tint=c=>`color-mix(in srgb, ${c} 16%, white)`;
const f1=n=>n.toFixed(1).replace('.',',');
function markPct(m){return m&&m.total?Math.min(100,pct(m.at,m.total)):0}
function markLabel(m){return m.kind==='video'?m.at+' de '+m.total+' min':m.kind==='page'?'página '+m.at+' de '+m.total:'questão '+m.at+' de '+m.total}
function markBar(m,color){return m?`<div class="mk"><div class="bar"><i style="width:${markPct(m)}%;background:${esc(color||'#7C8798')}"></i></div><span class="small muted">Parei em ${esc(markLabel(m))}</span></div>`:''}
function markForm(o){
  const m=o.mark;
  modal('Onde você parou',[
    {name:'kind',label:'O que você estava fazendo',type:'select',value:m?m.kind:'video',options:[['video','Videoaula (em minutos)'],['page','Material (em páginas)'],['list','Lista de exercícios (em questões)']]},
    {name:'at',label:'Parei em',type:'number',min:0,required:true,value:m?m.at:''},
    {name:'total',label:'Total',type:'number',min:1,required:true,value:m?m.total:''}
  ],'Salvar',v=>{o.mark={kind:v.kind,at:Math.max(0,parseInt(v.at)||0),total:Math.max(1,parseInt(v.total)||1)};persist();render()});
}
const COLORS=[['#2D5BE3','Azul'],['#0B7F6B','Verde'],['#7A4FD6','Roxo'],['#D9772B','Laranja'],['#C73E7A','Rosa'],['#0E8AA8','Ciano'],['#C23B2B','Vermelho'],['#5B6E76','Cinza']];
const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const $app=document.getElementById('app'), $nav=document.getElementById('nav'), $sync=document.getElementById('sync'), $mini=document.getElementById('miniHost');
const $bar=document.getElementById('bar'),$title=document.getElementById('pageTitle');

/* ---------- helpers ---------- */
/* ---------- estado ---------- */
let S = emptyState(), personalState = null;
const storage = createStorage({
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value)
});
let loadMessage = 'Pronto neste navegador';
try {
  S = storage.load();
} catch(error) {
  loadMessage = 'Falha ao carregar os dados locais. '+error.message;
}
let tab = createRouter(allRoutes, next => {
  tab = next;
  document.querySelector('#quickMenu').open = false;
  openGroup = groupFor(tab);
  openChild = childFor(tab);
  selSubj = null;
  render();
  window.scrollTo(0, 0);
});
let openGroup = groupFor(tab), openChild = childFor(tab), dashboardDate = today(), expandedIndicators = false;
let selSubj=null, calY=new Date().getFullYear(), calM=new Date().getMonth(), calSel=today();
let focusSel={area:'uni',subj:''}, P=null, tickId=null, M=null;
const REASONS=['Não sabia o conteúdo','Confundi conceitos','Erro de atenção','Faltou tempo','Chute'];
const tw=t=>t.weight||3, sw=s=>s.weight||3;

const areaName=a=>a==='personal-finance'?'Finanças pessoais':a==='finance-work'?'Ganhos profissionais':a==='work'?'MeuGuru':a==='uni'?'Universidade':(S.settings.conName||'Concurso');
const subj=id=>S.subjects.find(s=>s.id===id);
const topicExam=(t,s)=>{
  if(s.area!=='uni')return examOf(s);
  const future=S.academics.assessments.filter(item=>item.subject===s.id&&item.status==='Agendada'&&item.date>=today());
  return future.filter(item=>!item.topics.length||item.topics.includes(t.id)).map(item=>item.date).sort()[0]||'';
};
const examOf=s=>s?(s.area==='uni'?nextExam(S.academics,s):s.exam||S.settings.conDate||''):'';
const topicsAll=()=>S.subjects.flatMap(s=>s.topics.map(t=>({t,s})));

/* ---------- persistência ---------- */
function setSync(message) {
  $sync.textContent = message;
  $sync.dataset.status = message.startsWith('Falha') ? 'error' : 'ready';
}
function persist() {
  if (personalState) return;
  try {
    const unlocked = unlockedAchievements();
    if (!S.demo) {
      for (const name of unlocked) {
        if (!knownAchievements.has(name)) S.achievementDates[name] ||= Date.now();
      }
    }
    knownAchievements = unlocked;
    storage.save(S);
    setSync('Salvo neste navegador');
  } catch {
    setSync('Falha ao salvar. Exporte um backup.');
  }
}
function dataError(message) {
  modal('Dados', [], 'Entendi', () => {}, { text: message });
}
function showState(next) {
  S = next;
  knownAchievements = unlockedAchievements();
  selSubj = null;
  focusSel = { area: 'uni', subj: '' };
  P = null;
  M = null;
  routine.reset();
  life.reset();
  render();
}
function replaceState(next, confirmed = false) {
  if (personalState) return;
  try {
    if (confirmed) storage.restore(next);
    else storage.save(next);
    showState(next);
    setSync('Salvo neste navegador');
  } catch (error) {
    setSync('Falha ao restaurar os dados');
    setTimeout(() => dataError('A restauração falhou. ' + error.message));
  }
}
function leaveDemo() {
  if (!personalState) return;
  const previous = personalState;
  personalState = null;
  showState(previous.state);
  setSync(previous.status);
}
function downloadBackup() {
  try {
    const exported={...S,backupPrefs:{...S.backupPrefs,last:today()}};
    const backup=exportBackup(exported,new Date().toISOString());
    const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'minha-central-' + today() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    try{commitProfessional({backupPrefs:exported.backupPrefs});render();}
    catch{setSync('Backup exportado. A data da exportação não foi salva.');}
  } catch (error) {
    dataError('Não foi possível exportar. ' + error.message);
  }
}
async function chooseBackup(file) {
  if (!file) return;
  try {
    const raw=await file.text();
    const next=importBackup(raw);
    const imported=JSON.parse(raw);
    const created=new Date(imported.backupInfo?.createdAt||'');
    const info=[
      'Esquema '+imported.v,
      Number.isFinite(+created)?'Exportado em '+created.toLocaleString('pt-BR'):'',
      next.subjects.length+' disciplinas e matérias',
      next.work.activities.length+' atividades profissionais',
      next.personal.entries.length+' movimentações pessoais',
      (next.routine.events.length+next.routine.blocks.length)+' registros de agenda',
      (next.life.workouts.length+next.life.logs.length)+' registros de vida pessoal'
    ].filter(Boolean).join(' · ');
    const dialog=modal('Restaurar backup', [], 'Restaurar backup', () => replaceState(next, true),
      {text:info+'. A restauração substitui os dados atuais deste navegador.',danger:true});
    const exportButton=document.createElement('button');
    exportButton.type='button';exportButton.textContent='Exportar dados atuais';
    exportButton.addEventListener('click',downloadBackup);
    dialog?.querySelector('.row').prepend(exportButton);
  } catch (error) {
    dataError('Não foi possível importar. ' + error.message);
  }
}
/* ---------- revisão espaçada adaptativa ---------- */
const plan = (t, s, rating) => scheduleReview(t.rev, rating, S.settings, today(), topicExam(t,s));
function markStudied(t, s) {
  const date = today();
  const { it, next } = capReview(S.settings.i1, S.settings, date, topicExam(t,s));
  t.studied = date;
  t.rev = { n: 0, ease: 2.3, interval: it, next };
  t.revs ||= [];
}
function applyReview(t, s, rating) {
  const p = plan(t, s, rating);
  t.rev = { n: p.n, ease: p.ease, interval: p.it, next: p.next };
  (t.revs ||= []).push({ date: today(), r: rating });
}
const nextReview = (t, s) => reviewDate(t, topicExam(t,s));
const isDue = (t, s) => reviewIsDue(t, today(), topicExam(t,s));
const dueList = () => topicsAll().filter(({ t, s }) => isDue(t,s)).sort((a,b)=>nextReview(a.t,a.s).localeCompare(nextReview(b.t,b.s))||(a.t.rev.ease||2.3)-(b.t.rev.ease||2.3));

/* ---------- consultas ---------- */
const minutesOn=(d,a)=>S.sessions.filter(x=>x.date===d&&(!a||x.area===a)).reduce((s,x)=>s+x.min,0);
function streak(){const set=new Set(S.sessions.map(x=>x.date));let d=today();if(!set.has(d))d=addDays(d,-1);let n=0;while(set.has(d)){n++;d=addDays(d,-1)}return n}
function weekMin(sid){const from=addDays(today(),-6);return S.sessions.filter(x=>x.subj===sid&&x.date>=from).reduce((s,x)=>s+x.min,0)}
function acc(list){const t=list.reduce((s,q)=>s+q.total,0),c=list.reduce((s,q)=>s+q.correct,0);return {t,c,p:pct(c,t)}}

/* ---------- modal ---------- */
/* ---------- ações ---------- */
function logSession(area,sid,min,date,topic='',blockId=''){
  if(min<=0)return;
  const session={id:uid(),date:date||today(),area,subj:sid||'',min,topic};
  if(blockId){
    const next=structuredClone(S.routine);
    const block=next.blocks.find(item=>item.id===blockId);
    if(!block||block.status!=='Pendente')return;
    block.status='Concluído';
    commitProfessional({routine:next,sessions:[...S.sessions,session]});
    return;
  }
  S.sessions.push(session);persist();
}
function beep(){try{const a=new (window.AudioContext||window.webkitAudioContext)(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=880;g.gain.value=.08;o.start();setTimeout(()=>{o.stop();a.close()},350)}catch(e){}}
function startPomo(area,sid,topic='',block=''){if(P)return;const m=S.settings.focus;P={mode:'focus',area,subj:sid,topic,block,start:Date.now(),end:Date.now()+m*60000,mins:m};if(!tickId)tickId=setInterval(tick,1000);render()}
function tick(){
  if(!P&&!M){clearInterval(tickId);tickId=null;return}
  if(S.settings.privacy==='on')hideMoney($app);
  if(M){const sc=Math.floor((Date.now()-M.start)/1000),tt=pad(Math.floor(sc/60))+':'+pad(sc%60);document.querySelectorAll('[data-mclock]').forEach(e=>e.textContent=tt)}
  if(!P||P.remaining!==undefined)return;
  if(Date.now()>=P.end){
    beep();
    if(P.mode==='focus'){try{logSession(P.area,P.subj,P.mins,undefined,P.topic,P.block);}
      catch(error){P.remaining=0;render();dataError(error.message);return;}const m=S.settings.brk;P={mode:'break',area:P.area,subj:P.subj,start:Date.now(),end:Date.now()+m*60000,mins:m}}
    else P=null;
    render();return;
  }
  const left=Math.max(0,Math.ceil((P.remaining??(P.end-Date.now()))/1000)),t=pad(Math.floor(left/60))+':'+pad(left%60);
  document.querySelectorAll('[data-clock]').forEach(e=>e.textContent=t);
  document.title=(P.mode==='focus'?'Foco ':'Pausa ')+t+' · Minha Central';
}
function stopPomo(){
  if(P&&P.mode==='focus'){const el=Math.min(P.mins,Math.floor((P.mins*60000-(P.remaining??Math.max(0,P.end-Date.now())))/60000));if(el>=1)logSession(P.area,P.subj,el,undefined,P.topic)}
  P=null;document.title='Minha Central';render();
}

function subjectForm(area,s){
  modal(s?'Editar '+(area==='uni'?'disciplina':'matéria'):(area==='uni'?'Nova disciplina':'Nova matéria'),[
    {name:'name',label:'Nome',value:s?s.name:'',required:true,ph:area==='uni'?'Ex.: Cálculo II':'Ex.: Direito Constitucional'},
    {name:'color',label:'Cor',type:'select',value:s?s.color:COLORS[S.subjects.filter(x=>x.area===area).length%COLORS.length][0],options:COLORS},
    {name:'period',label:'Período preferido para estudar',type:'select',value:s?(s.period||'tarde'):'tarde',options:PERIODS},
    ...(area==='uni'?[{name:'semester',label:'Semestre',type:'select',value:s?.semesterId||S.academics.active,options:[['','Sem semestre'],...S.academics.semesters.map(item=>[item.id,item.name])]}]:
      [{name:'exam',label:'Data da prova desta matéria (opcional)',type:'date',value:s?.exam,hint:'Deixe vazio enquanto não houver edital.'}]),
    ...(area==='con'?[{name:'weight',label:'Peso no edital (1 a 5)',type:'select',value:s?sw(s):3,options:[1,2,3,4,5].map(n=>[n,String(n)])}]:[])
  ],'Salvar',v=>{
    const apply=()=>{
      const target=s||{id:uid(),area,topics:[],links:[]};
      Object.assign(target,{name:v.name,color:v.color,period:v.period});
      if(area==='con')Object.assign(target,{exam:v.exam,weight:Number(v.weight)||3});
      else if(v.semester)target.semesterId=v.semester;
      else delete target.semesterId;
      if(!s)S.subjects.push(target);
      persist();render();
    };
    if(s?.semesterId&&s.semesterId!==v.semester)confirmBox('Transferir disciplina preservando o histórico?', 'Transferir',apply);
    else apply();
  });
}
function timeForm(area,sid){
  const opts=S.subjects.filter(s=>s.area===area).map(s=>[s.id,s.name]);
  modal('Registrar tempo de estudo',[
    {name:'subj',label:area==='uni'?'Disciplina':'Matéria',type:'select',value:sid||'',options:[['','Sem matéria específica'],...opts]},
    {name:'min',label:'Minutos estudados',type:'number',min:1,required:true,value:S.settings.focus},
    {name:'date',label:'Dia',type:'date',value:today()}
  ],'Registrar',v=>{logSession(area,v.subj,Math.max(1,parseInt(v.min)||0),v.date||today());render()});
}
function questForm(area,sid){
  const subs=S.subjects.filter(s=>s.area===area);
  if(!subs.length){modal('Registrar questões',[],'Entendi',()=>{},{text:'Cadastre primeiro uma '+(area==='uni'?'disciplina':'matéria')+'.'});return}
  modal('Registrar questões',[
    {name:'subj',label:area==='uni'?'Disciplina':'Matéria',type:'select',value:sid||subs[0].id,options:subs.map(s=>[s.id,s.name])},
    {name:'topic',label:'Conteúdo (opcional)',value:'',ph:'Nome do conteúdo'},
    {name:'source',label:'Fonte (opcional)'},
    {name:'time',label:'Minutos utilizados',type:'number',min:0},
    {name:'notes',label:'Observações',type:'textarea'},
    {name:'total',label:'Questões feitas',type:'number',min:1,required:true},
    {name:'correct',label:'Acertos',type:'number',min:0,required:true},
    ...(area==='con'?[{name:'banca',label:'Banca (opcional)',ph:'Ex.: Cebraspe, FGV, FCC'}]:[]),
    {name:'date',label:'Dia',type:'date',value:today()}
  ],'Registrar',v=>{const t=Math.max(1,parseInt(v.total)||0),c=Math.min(t,Math.max(0,parseInt(v.correct)||0));S.questions.push({id:uid(),date:v.date||today(),area,subj:v.subj,total:t,correct:c,banca:v.banca||'',topic:v.topic,source:v.source,time:Number(v.time),notes:v.notes});persist();render()});
}
function taskForm(area,tk){
  const subs=S.subjects.filter(s=>s.area===area);
  modal(tk?'Editar atividade':'Nova atividade',[
    {name:'title',label:'Atividade',required:true,value:tk?tk.title:'',ph:'Ex.: Lista 3 de exercícios'},
    {name:'subj',label:area==='uni'?'Disciplina':'Matéria',type:'select',value:tk?tk.subj:'',options:[['','Nenhuma'],...subs.map(s=>[s.id,s.name])]},
    {name:'due',label:'Prazo',type:'date',required:true,value:tk?tk.due:addDays(today(),7)},
    {name:'period',label:'Período do dia',type:'select',value:tk?(tk.period||''):'',options:[['','Padrão da disciplina'],...PERIODS]},
    {name:'time',label:'Hora do prazo (opcional)',type:'time',value:tk?.time},
    ...(area==='uni'?[{name:'type',label:'Tipo',type:'select',value:tk?.type,options:['Lista de exercícios','Relatório','Trabalho','Seminário','Projeto','Aula prática','Pesquisa','Atividade avaliativa','Outros'].map(x=>[x,x])},
      {name:'requested',label:'Solicitada em',type:'date',value:tk?.requested},
      {name:'status',label:'Status',type:'select',value:tk?.status||(tk?.done?'Concluída':'A fazer'),options:['A fazer','Fazendo','Concluída','Entregue','Cancelada'].map(x=>[x,x])},
      {name:'priority',label:'Prioridade',type:'select',value:tk?.priority,options:['Normal','Alta','Baixa'].map(x=>[x,x])},
      {name:'estimate',label:'Tempo estimado (min)',type:'number',min:0,value:tk?.estimate},
      {name:'spent',label:'Tempo efetivo (min)',type:'number',min:0,value:tk?.spent},
      {name:'score',label:'Nota ou valor',value:tk?.score},
      {name:'checklist',label:'Checklist (um item por linha)',type:'textarea',value:tk?.checklist},
      {name:'materials',label:'Links e materiais',type:'textarea',value:tk?.materials}]:[]),
    {name:'notes',label:'Observações do professor (opcional)',type:'textarea',value:tk?tk.notes:''}
  ],'Salvar',v=>{
    const target=tk||{id:uid(),area,done:false};
    Object.assign(target,v);
    if(v.status){
      target.done=['Concluída','Entregue','Cancelada'].includes(v.status);
      target.doneAt=target.done?(target.doneAt||today()):null;
    }
    if(!tk)S.tasks.push(target);
    persist();render();
  });
}
function topicsForm(sid){
  modal('Adicionar conteúdos',[{name:'list',label:'Um conteúdo por linha',type:'textarea',required:true,
    hint:'Para criar subtópicos, indente as linhas abaixo do tópico pai.'}],'Adicionar',v=>{
    subj(sid).topics.push(...parseTopics(v.list,uid));persist();render();
  });
}
function topicEdit(sid,tid){
  const s=subj(sid),t=s.topics.find(item=>item.id===tid);
  const parents=s.topics.some(item=>item.parent===tid)?[]:s.topics.filter(item=>item.id!==tid&&!item.parent);
  modal('Editar conteúdo',[
    {name:'name',label:'Nome',value:t.name,required:true},{name:'url',label:'Link de material',value:t.url||''},
    {name:'parent',label:'Tópico pai',type:'select',value:t.parent||'',options:[['','Nenhum'],...parents.map(item=>[item.id,item.name])]},
    {name:'weight',label:'Peso no edital (1 a 5)',type:'select',value:tw(t),options:[1,2,3,4,5].map(n=>[n,String(n)])},
    {name:'difficulty',label:'Dificuldade',type:'select',value:t.difficulty||'Média',options:['Baixa','Média','Alta'].map(name=>[name,name])},
    {name:'estimate',label:'Minutos estimados',type:'number',min:1,value:t.estimate||25}
  ],'Salvar',v=>{
    Object.assign(t,{name:v.name,url:safeUrl(v.url),weight:Number(v.weight)||3,parent:v.parent,difficulty:v.difficulty,
      estimate:Math.max(1,parseInt(v.estimate)||25)});persist();render();
  });
}
function linkForm(sid){
  modal('Adicionar link',[
    {name:'title',label:'Título',required:true,ph:'Ex.: Playlist de Cálculo II'},
    {name:'url',label:'Endereço',required:true,ph:'youtube.com/…'},
    {name:'kind',label:'Tipo',type:'select',value:'Videoaula',options:['Videoaula','Material','Site','Outro'].map(x=>[x,x])}
  ],'Adicionar',v=>{const u=safeUrl(v.url);if(!u){setTimeout(() => dataError('Informe um endereço HTTP ou HTTPS válido.'));return}subj(sid).links.push({id:uid(),title:v.title,url:u,kind:v.kind});persist();render()});
}

function subjPct(s){return topicProgress(s.topics,tw).weighted;}
let editalSearch='';
function editalPct(subs,contest){
  const weight=s=>contest?.subjects.find(item=>item.subject===s.id)?.weight||sw(s);
  const total=subs.filter(s=>s.topics.length).reduce((sum,s)=>sum+weight(s),0);
  return total?Math.round(subs.filter(s=>s.topics.length).reduce((sum,s)=>sum+weight(s)*subjPct(s),0)/total):0;
}
function cycleData() {
  const subjects = S.subjects.filter(subject => subject.area === 'con');
  const config=S.academics.cycle;
  const members=config?.members?.length?subjects.filter(item=>config.members.includes(item.id)):subjects;
  const targets = allocateCycle(cycleWeights(members,S.questions,dueList(),config?.adaptive), S.settings.cycleMin);
  const start = S.cycleStart || today();
  return members.map((s, index) => {
    const target = targets[index];
    const done = S.sessions.filter(session => session.subj === s.id && session.date >= start && (!config?.excluded?.includes(session.id))).reduce((sum, session) => sum + session.min, 0);
    const left=Math.max(0,target-done);
    return {s,target,done,left,blocks:splitSessions(target,config?.minSession||1,config?.maxSession||S.settings.cycleMin)};

  });
}
const nextCycle = () => {
  const config=S.academics.cycle;
  if(config?.days?.length&&!config.days.includes(parse(today()).getDay()))return null;
  return cycleData().filter(row=>row.left>0&&row.blocks).sort((a,b)=>
    Number(b.s.id===config?.priority)-Number(a.s.id===config?.priority)||b.left-a.left)[0]||null;
};
const planMap = () => {
  const date=today();
  const subjects=academics.selected().flatMap(s=>{
    const exams=new Map();
    for(const t of s.topics){
      const exam=topicExam(t,s);
      if(!exam)continue;
      if(!exams.has(exam))exams.set(exam,{...s,exam,topics:[]});
      exams.get(exam).topics.push(t);
    }
    return [...exams.values()];
  });
  const end=subjects.map(s=>s.exam).sort().at(-1)||date;
  return distributeTopics(subjects,date,{limit:S.settings.uniGoal,lessons:classesBetween(S,date,end),manual:S.academics.planDates});
};

function startMock(){M={start:Date.now()};if(!tickId)tickId=setInterval(tick,1000);render()}
function endMock(){const mins=Math.max(1,Math.round((Date.now()-M.start)/60000));M=null;render();mockForm(null,mins)}
function mockForm(mk,mins){
  modal(mk?'Editar simulado':'Registrar simulado',[
    {name:'name',label:'Nome do simulado',required:true,value:mk?mk.name:''},
    {name:'banca',label:'Banca (opcional)',value:mk?mk.banca:'',ph:'Ex.: Cebraspe, FGV, FCC'},
    {name:'total',label:'Questões',type:'number',min:1,required:true,value:mk?mk.total:''},
    {name:'correct',label:'Acertos',type:'number',min:0,required:true,value:mk?mk.correct:''},
    {name:'minutes',label:'Tempo gasto (minutos)',type:'number',min:1,value:mk?.minutes||mins||''},
    {name:'limit',label:'Tempo da prova (minutos, opcional)',type:'number',min:1,value:mk?.limit||''},
    {name:'contest',label:'Concurso',type:'select',value:mk?.contest||'',options:[['','Sem concurso'],...S.academics.contests.map(item=>[item.id,item.name])]},
    {name:'blank',label:'Questões em branco',type:'number',min:0,value:mk?.blank},
    {name:'score',label:'Nota (conforme regra informada)',value:mk?.score},
    {name:'rule',label:'Regra de pontuação',value:mk?.rule},
    {name:'correctPoints',label:'Pontos por acerto (opcional)',type:'number',min:0,value:mk?.correctPoints},
    {name:'penalty',label:'Desconto por erro (opcional)',type:'number',min:0,value:mk?.penalty},
    ...S.subjects.filter(item=>item.area==='con').flatMap(item=>{
      const row=mk?.breakdown?.find(row=>row.subject===item.id);
      return [{name:'total_'+item.id,label:item.name+' · questões',type:'number',min:0,value:row?.total},
        {name:'correct_'+item.id,label:item.name+' · acertos',type:'number',min:0,value:row?.correct}];
    }),
    {name:'notes',label:'Observações',type:'textarea',value:mk?.notes},
    {name:'date',label:'Dia',type:'date',value:mk?mk.date:today()}
  ],'Salvar',v=>{
    const total=Math.max(1,parseInt(v.total)||0),correct=Math.min(total,Math.max(0,parseInt(v.correct)||0));
    const blank=Math.min(total-correct,Math.max(0,parseInt(v.blank)||0));
    const breakdown=S.subjects.filter(item=>item.area==='con'&&Number(v['total_'+item.id])>0).map(item=>{
      const count=parseInt(v['total_'+item.id]),right=parseInt(v['correct_'+item.id])||0;
      return {subject:item.id,total:count,correct:Math.min(count,right)};
    });
    const result={name:v.name,banca:v.banca,total,correct,minutes:parseInt(v.minutes)||0,limit:parseInt(v.limit)||0,date:v.date||today(),
      contest:v.contest,blank,score:v.score,rule:v.rule,notes:v.notes,breakdown,correctPoints:v.correctPoints,penalty:v.penalty};
    if(mk)Object.assign(mk,result);
    else{
      S.mocks.push({id:uid(),...result});
      if(result.minutes)S.sessions.push({id:uid(),date:result.date,area:'con',subj:'',min:result.minutes});
    }
    persist();render();
  });
}
function errorForm(area,er){
  const subs=S.subjects.filter(s=>s.area===area);
  modal(er?'Editar erro':'Registrar erro',[
    {name:'subj',label:area==='uni'?'Disciplina':'Matéria',type:'select',value:er?er.subj:'',options:[['','Sem matéria específica'],...subs.map(s=>[s.id,s.name])]},
    {name:'topic',label:'Assunto (opcional)',value:er?er.topic:'',ph:'Ex.: Crase antes de pronome'},
    {name:'what',label:'Questão ou dúvida',type:'textarea',required:true,value:er?er.what:''},
    {name:'why',label:'Motivo do erro',type:'select',value:er?er.why:REASONS[0],options:REASONS.map(x=>[x,x])},
    {name:'fix',label:'Resposta certa ou o que revisar',type:'textarea',value:er?.fix},
    {name:'explanation',label:'Explicação',type:'textarea',value:er?.explanation},
    {name:'board',label:'Banca',value:er?.board},
    {name:'link',label:'Link',value:er?.link},
    {name:'date',label:'Data',type:'date',value:er?.date||today()},
    {name:'review',label:'Próxima revisão',type:'date',value:er?.review}
  ],'Salvar',v=>{const o={subj:v.subj,topic:v.topic,what:v.what,why:v.why,fix:v.fix,explanation:v.explanation,board:v.board,link:safeUrl(v.link),date:v.date||today(),review:v.review};if(er)Object.assign(er,o);else S.errors.push({id:uid(),area,date:today(),resolved:false,...o});persist();render()});
}
function reviewNow(preferred){
  const ov=document.createElement('div');ov.className='ov';document.body.appendChild(ov);
  const close=()=>{ov.remove();render()};
  const show=()=>{
    const q=dueList();
    if(!q.length){ov.innerHTML='<div class="md"><h2>Fila concluída</h2><p class="muted">Nenhuma revisão pendente agora.</p><button class="pri" data-c="1">Fechar</button></div>';ov.querySelector('[data-c]').onclick=close;return}
    const x=q.find(entry => entry.t.id === preferred) || q[0],t=x.t,s=x.s,late=Math.max(0,diff(today(),nextReview(t,s)));
    ov.innerHTML=`<div class="md"><div class="row sb"><span class="tag warn">${q.length} na fila</span><button class="sm ghost" data-c="1">Fechar</button></div><h2>${esc(t.name)}</h2><p class="muted small">${esc(s.name)}${late?' · atrasada '+late+(late>1?' dias':' dia'):''}</p><p>Tente lembrar do conteúdo antes de avaliar como foi.</p><div class="rate" style="display:grid;grid-template-columns:1fr 1fr">${[[0,'Esqueci'],[1,'Difícil'],[2,'Bom'],[3,'Fácil']].map(r=>`<button data-r="${r[0]}">${r[1]} · ${plan(t,s,r[0]).it}d</button>`).join('')}</div></div>`;
    ov.querySelector('[data-c]').onclick=close;
    ov.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{preferred=null;applyReview(t,s,+b.dataset.r);persist();show()});
  };
  show();
}
function vPlan(){
  const subs=academics.selected().map(s=>({...s,exam:examOf(s)})).filter(s=>s.exam&&s.exam>today()).sort((a,b)=>a.exam.localeCompare(b.exam));
  if(!subs.length)return '<div class="empty"><h3>Nenhuma prova com data</h3><p>Cadastre avaliações na página Provas e o app distribui os conteúdos que faltam nos dias disponíveis.</p></div>';
  const pm=planMap(),days=[];for(let i=0;i<7;i++)days.push(addDays(today(),i));
  return `<div class="grid" style="margin-bottom:16px">${subs.map(s=>{const pend=s.topics.filter(t=>!t.studied).length,d=studyDays(s.exam,today());return `<div class="card" style="border-left:6px solid ${esc(s.color)}"><h3>${esc(s.name)}</h3><p class="small muted">Prova ${fmtFull(s.exam)} (${rel(s.exam)})</p><p style="margin-top:8px">${pend?`<b>${pend}</b> conteúdo${pend>1?'s':''} para estudar em <b>${d}</b> dia${d>1?'s':''}, cerca de <b>${(pend/d).toFixed(1).replace('.',',')}</b> por dia. ${diff(s.exam,today())>2?'Os 2 últimos dias ficam livres para revisão geral.':''}`:'Todos os conteúdos já foram estudados. Foque nas revisões.'}</p></div>`}).join('')}</div>
  <div class="card"><h2>Próximos 7 dias</h2>${pm.overload?'<p class="pf-warning">Tempo insuficiente para ' + pm.overload + ' conteúdo(s) antes da prova.</p>':''}${days.map(d=>{const l=pm[d]||[];return `<div class="item"><div class="t"><b>${fmt(d)}</b> <span class="muted small">${d===today()?'hoje':parse(d).toLocaleDateString('pt-BR',{weekday:'long'})}</span>${l.length?l.map(x=>`<div class="small"><span class="dot" style="background:${esc(x.s.color)}"></span>${esc(x.t.name)} <span class="muted">· ${esc(x.s.name)}</span> <button class="sm" data-ac="reschedule" data-id="${esc(x.t.id)}">Reagendar</button></div>`).join(''):'<div class="small muted">Nada planejado</div>'}</div></div>`}).join('')}</div>`;
}
let editalContest='';
function vEdital(){
  const contest=S.academics.contests.find(item=>item.id===editalContest);
  const subs=S.subjects.filter(s=>s.area==='con'&&(!contest||contest.subjects.some(item=>item.subject===s.id)));
  const ov=editalPct(subs,contest),simple=topicProgress(subs.flatMap(s=>s.topics),()=>1).simple;
  const status=t=>{
    if(!t.studied)return 'Não iniciado';
    const performance=acc(S.questions.filter(item=>item.topic===t.id||item.topic===t.name));
    if((t.rev?.n||0)>=3&&performance.t>=20&&performance.p>=80)return 'Consolidado';
    return t.rev?.n?'Em revisão':'Estudado';
  };
  const topic=t=>`<label class="item"><span class="t"><input type="checkbox" data-act="ed-toggle" data-id="${t.id}"${t.studied?' checked':''}> ${esc(t.name)}</span>
    <span class="tag">Peso ${tw(t)} · ${esc(t.difficulty||'Média')} · ${status(t)}</span></label>`;
  return `<section class="card con mg-section"><h2>Edital verticalizado</h2><p>${ov}% ponderado · ${simple}% simples</p>
    <label>Concurso <select data-act="edital-contest"><option value="">Preparação contínua</option>${S.academics.contests.map(item=>`<option value="${item.id}"${item.id===editalContest?' selected':''}>${esc(item.name)}</option>`).join('')}</select></label>
    <form id="edital-search" class="row"><label>Pesquisar <input name="query" value="${esc(editalSearch)}"></label><button class="sm">Pesquisar</button></form>
    <p class="small muted">Quando há subtópicos, somente eles entram no cálculo. Consolidação exige três revisões e pelo menos 80% em 20 questões registradas.</p></section>
    ${subs.map(s=>`<section class="card mg-section"><h3>${esc(s.name)} · ${subjPct(s)}%</h3>${topicTree(s.topics)
      .filter(({item,children})=>[s.name,item.name,...children.map(row=>row.name)].some(name=>name.toLocaleLowerCase('pt-BR').includes(editalSearch.toLocaleLowerCase('pt-BR'))))
      .map(({item,children})=>children.length?`<details open><summary>${esc(item.name)} · ${children.length} subtópicos</summary>${children.map(topic).join('')}</details>`:topic(item)).join('')}</section>`).join('')||'<p class="muted">Cadastre matérias em Concurso.</p>'}`;
}
function vCiclo(){
  const c=cycleData();
  if(!c.length)return '<div class="empty"><h3>Sem matérias no ciclo</h3><p>Cadastre as matérias do concurso e dê um peso a cada uma. O ciclo divide o tempo da rodada de acordo com esses pesos.</p></div>';
  const unavailable=c.filter(item=>!item.blocks);
  const history=S.academics.cycle?.rounds||[];
  const nc=nextCycle(),start=S.cycleStart||today(),tot=c.reduce((a,x)=>a+x.target,0),dn=c.reduce((a,x)=>a+Math.min(x.done,x.target),0);
  return `<div class="card con" style="margin-bottom:16px"><div class="row sb"><h2>Rodada atual</h2><span class="tag con">desde ${fmt(start)}</span></div><p style="margin:8px 0">${nc?`Estude agora: <b>${esc(nc.s.name)}</b>. Faltam ${hm(nc.left)} nesta matéria.${S.academics.cycle?.maxSession?` Sessão sugerida de ${hm(Math.min(nc.left,S.academics.cycle.maxSession))}.`:''}`:unavailable.length?'Ajuste os limites de sessão para completar a distribuição.':c.some(item=>item.left>0)?'Hoje está fora dos dias disponíveis configurados.':'Rodada completa. Comece uma nova quando quiser.'}</p><div class="bar"><i style="width:${pct(dn,tot)}%;background:var(--con)"></i></div><p class="small muted" style="margin-top:6px">${hm(dn)} de ${hm(tot)}. O tempo registrado em cada matéria conta para a rodada.</p><div class="row" style="margin-top:12px"><button class="sm" data-ac="cycle-config">Configurar ciclo</button><button class="sm con" data-act="cycle-new">Começar nova rodada hoje</button>${nc?`<button class="sm" data-act="log-time" data-a="con" data-id="${nc.s.id}">Registrar tempo em ${esc(nc.s.name)}</button>`:''}</div></div>
  ${unavailable.length?`<p class="pf-warning">A duração do ciclo e os limites de sessão são incompatíveis para ${unavailable.map(item=>esc(item.s.name)).join(', ')}.</p>`:''}
  <div class="card">${c.map(x=>`<div class="item"><div class="t"><span class="dot" style="background:${esc(x.s.color)}"></span><b>${esc(x.s.name)}</b> <span class="tag">peso ${sw(x.s)}</span><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100,pct(x.done,x.target))}%;background:${esc(x.s.color)}"></i></div></div><span class="small">${hm(x.done)} / ${hm(x.target)}${x.blocks?.length?' · '+x.blocks.map(hm).join(', '):''}</span></div>`).join('')}<p class="hint" style="margin-top:8px">${S.academics.cycle?.adaptive?'Modo adaptativo: pesos, acertos a partir de 20 questões, revisões vencidas e conteúdos pendentes.':'Modo proporcional aos pesos das matérias.'}</p></div>
  <details class="card"><summary>Histórico de rodadas</summary>${history.map(item=>`<p>${fmtFull(item.start)} a ${fmtFull(item.end)} · ${hm(item.subjects.reduce((sum,row)=>sum+row.done,0))} estudados</p>`).join('')||'<p>Nenhuma rodada encerrada.</p>'}</details>`;
}
function mockChart(list){
  const l=[...list].sort((a,b)=>a.date.localeCompare(b.date)).slice(-10);if(l.length<2)return '';
  const W=480,H=200,L=34,R=6,T=14,B=28,pw=W-L-R,ph=H-T-B,bw=pw/l.length,y=v=>T+ph-v/100*ph;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Percentual de acertos nos últimos simulados">`;
  [0,25,50,75,100].forEach(v=>s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#DCE4E7"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`);
  l.forEach((m,i)=>{const p=pct(m.correct,m.total),cx=L+i*bw+bw/2,w=Math.min(36,bw*.6);s+=`<rect x="${cx-w/2}" y="${y(p)}" width="${w}" height="${p/100*ph}" fill="#0B7F6B"><title>${esc(m.name)}: ${p}%</title></rect><text x="${cx}" y="${y(p)-4}" text-anchor="middle">${p}</text><text x="${cx}" y="${H-8}" text-anchor="middle">${fmt(m.date)}</text>`});
  return s+`</svg>`;
}
const performanceRange={};
function academicPerformance(area){
  const range=performanceRange[area]||30;
  const from=addDays(today(),1-range);
  const inRange=item=>item.date>=from&&item.date<=today();
  const subjects=S.subjects.filter(item=>item.area===area&&(area==='con'||!S.academics.active||item.semesterId===S.academics.active));
  const ids=new Set(subjects.map(item=>item.id));
  const byArea=item=>item.area===area&&(!item.subj||ids.has(item.subj))&&inRange(item);
  const sessions=S.sessions.filter(byArea),questions=S.questions.filter(byArea),q=acc(questions);
  const reviews=subjects.flatMap(item=>item.topics.flatMap(topic=>topic.revs||[])).filter(inRange).length;
  const scores=area==='con'?S.mocks.filter(inRange):[];
  const history=subjects.map(s=>{
    const minutes=sessions.filter(item=>item.subj===s.id).reduce((sum,item)=>sum+item.min,0);
    const subjectsQuestions=acc(questions.filter(item=>item.subj===s.id));
    return `<div class="item"><div><b>${esc(s.name)}</b><p class="muted small">${hm(minutes)} estudados · ${subjectsQuestions.c}/${subjectsQuestions.t} acertos</p>
      <progress max="${Math.max(s.topics.length,1)}" value="${s.topics.filter(t=>t.studied).length}" aria-label="Conteúdos estudados"></progress></div></div>`;
  }).join('');
  return `<section class="card mg-section"><div class="row sb"><h2>${area==='uni'?'Desempenho universitário':'Desempenho do Concurso'}</h2>
    <label>Período <select data-act="performance-range" data-a="${area}">${[7,30,90].map(n=>`<option value="${n}"${n===range?' selected':''}>Últimos ${n} dias</option>`).join('')}</select></label></div>
    <div class="tiles"><div class="tile"><b>${hm(sessions.reduce((sum,item)=>sum+item.min,0))}</b><p>Tempo de estudo</p></div>
      <div class="tile"><b>${q.c}/${q.t}</b><p>Acertos em questões</p></div><div class="tile"><b>${reviews}</b><p>Revisões realizadas</p></div></div>
    <p class="small muted">Questões com amostra pequena servem apenas como referência.</p>${history||'<p class="muted">Nenhuma matéria neste recorte.</p>'}
    ${scores.length>1?mockChart(scores):''}
    <div class="row">${area==='uni'?'<a href="#notas">Notas e médias</a><a href="#frequencia">Frequência</a><a href="#provas">Próximas avaliações</a>':
    '<a href="#edital">Progresso do edital</a><a href="#simulados">Simulados e taxas por banca</a>'}</div></section>`;
}
function vMock(){
  const ms=[...S.mocks].sort((a,b)=>b.date.localeCompare(a.date)),B=Object.create(null);
  const addB=(n,t,c)=>{if(!n)return;const k=n.toLowerCase(),b=B[k]=B[k]||{n,t:0,c:0};b.t+=t;b.c+=c};
  S.questions.filter(q=>q.area==='con').forEach(q=>addB(q.banca,q.total,q.correct));
  S.mocks.forEach(m=>addB(m.banca,m.total,m.correct));
  const bl=Object.values(B).sort((a,b)=>b.t-a.t);
  const topics=new Map();
  for(const item of S.questions.filter(item=>item.area==='con'&&item.topic)){
    const key=(subj(item.subj)?.name||'Matéria')+' · '+item.topic;
    if(!topics.has(key))topics.set(key,[]);
    topics.get(key).push(item);
  }
  const topicSummary=[...topics].map(([name,items])=>({name,...acc(items)})).sort((a,b)=>(b.t-b.c)-(a.t-a.c));
  return `<div class="row sb" style="margin-bottom:12px"><div><h2>Simulados</h2><p class="muted small">Cronometre a prova inteira e registre o resultado ao finalizar.</p></div><div class="row"><button class="sm" data-act="log-q" data-a="con">Registrar questões</button><button class="con sm" data-act="mock-start"${M?' disabled':''}>Iniciar simulado</button><button class="sm" data-act="mock-add">Registrar sem cronômetro</button></div></div>
  ${ms.length>1?`<div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:6px">Evolução dos acertos (%)</h3>${mockChart(S.mocks)}</div>`:''}
  <div class="card" style="margin-bottom:16px">${ms.length?ms.map(m=>{const p=pct(m.correct,m.total),mq=m.minutes&&m.total?(m.minutes/m.total).toFixed(1).replace('.',','):'';return `<div class="item"><div class="t"><b>${esc(m.name)}</b>${m.banca?` <span class="tag con">${esc(m.banca)}</span>`:''}<div class="small muted">${fmtFull(m.date)} · ${m.correct}/${m.total} acertos (${p}%)${m.minutes?' · '+m.minutes+' min, '+mq+' min por questão':''}${m.limit?` · ${m.minutes<=m.limit?'dentro do tempo':'passou '+(m.minutes-m.limit)+' min do limite'}`:''}</div>
    ${m.blank!==undefined?`<div class="small muted">${m.total-m.correct-m.blank} erros · ${m.blank} em branco</div>`:''}
    ${m.score?`<div class="small">Nota registrada: ${esc(m.score)}</div>`:''}
    ${m.correctPoints?`<div class="small">Pontuação pela regra configurada: ${f1(m.correct*Number(m.correctPoints)-(m.total-m.correct-(m.blank||0))*Number(m.penalty||0))}</div>`:''}
    ${m.breakdown?.length?`<details><summary>Desempenho por matéria</summary>${m.breakdown.map(item=>`<p>${esc(subj(item.subject)?.name||'Matéria')} · ${item.correct}/${item.total} acertos</p>`).join('')}</details>`:''}</div><div class="row"><button class="sm ghost" data-act="mock-edit" data-id="${m.id}">Editar</button><button class="sm ghost danger" data-act="mock-del" data-id="${m.id}">Excluir</button></div></div>`}).join(''):'<p class="muted">Nenhum simulado registrado ainda.</p>'}</div>
  <div class="card"><h2>Desempenho por banca</h2><p class="muted small" style="margin:4px 0 8px">Junta questões avulsas e simulados em que você informou a banca.</p>${bl.length?`<div class="overflow"><table><thead><tr><th>Banca</th><th>Questões</th><th>Acertos</th></tr></thead><tbody>${bl.map(b=>`<tr><td>${esc(b.n)}</td><td>${b.t}</td><td>${pct(b.c,b.t)}% (${b.c}/${b.t})</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Informe a banca ao registrar questões ou simulados para ver a comparação aqui.</p>'}</div>
  <div class="card mg-section"><h2>Questões por conteúdo</h2>${topicSummary.map(item=>`<div class="item"><b>${esc(item.name)}</b><span>${item.c}/${item.t} acertos · ${item.t-item.c} erros</span></div>`).join('')||'<p class="muted">Informe o conteúdo nos registros de questões.</p>'}</div>`;
}
const errorFilters={};
function vErr(a){
  const f=errorFilters[a]||{};
  const l=S.errors.filter(e=>e.area===a&&(!f.subject||e.subj===f.subject)&&(!f.reason||e.why===f.reason)&&
    (!f.topic||(e.topic||'').toLocaleLowerCase('pt-BR').includes(f.topic.toLocaleLowerCase('pt-BR')))&&
    (!f.status||e.resolved===(f.status==='closed'))).sort((x,y)=>(x.resolved-y.resolved)||y.date.localeCompare(x.date)),open=l.filter(e=>!e.resolved),by=Object.create(null);
  open.forEach(e=>by[e.why]=(by[e.why]||0)+1);
  return `<div class="row sb" style="margin-bottom:12px"><div><h2>Caderno de erros</h2><p class="muted small">Anote por que errou e o que revisar. Marque como resolvido depois de estudar.</p></div><button class="pri sm" data-act="err-add" data-a="${a}">Registrar erro</button></div>
  <form id="error-filters" data-area="${a}" class="card pf-fields"><label>Matéria <select name="subject"><option value="">Todas</option>${S.subjects.filter(s=>s.area===a).map(s=>`<option value="${esc(s.id)}"${f.subject===s.id?' selected':''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label>Motivo <select name="reason"><option value="">Todos</option>${REASONS.map(reason=>`<option${f.reason===reason?' selected':''}>${esc(reason)}</option>`).join('')}</select></label>
    <label>Conteúdo <input name="topic" value="${esc(f.topic||'')}"></label>
    <label>Status <select name="status"><option value="">Todos</option><option value="open"${f.status==='open'?' selected':''}>Em aberto</option><option value="closed"${f.status==='closed'?' selected':''}>Resolvido</option></select></label>
    <button class="sm" type="submit">Filtrar</button></form>
  ${open.length?`<div class="row" style="margin-bottom:12px">${Object.entries(by).sort((x,y)=>y[1]-x[1]).map(([k,v])=>`<span class="tag ${k===REASONS[0]?'warn':''}">${esc(k)}: ${v}</span>`).join('')}</div>`:''}
  <div class="card">${l.length?l.map(e=>{const s=subj(e.subj);return `<div class="item"><div class="t"><label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin:0"><input type="checkbox" style="width:auto;margin-top:4px" data-act="err-toggle" data-id="${e.id}"${e.resolved?' checked':''}><span><b${e.resolved?' style="text-decoration:line-through;color:var(--muted)"':''}>${esc(e.what)}</b><span class="small muted" style="display:block">${s?esc(s.name)+' · ':''}${e.topic?esc(e.topic)+' · ':''}${esc(e.why)} · ${fmt(e.date)}</span>${e.fix?`<span class="small" style="display:block;margin-top:2px">Revisar: ${esc(e.fix)}</span>`:''}</span></label></div><div class="row">${e.review?`<button class="sm" data-act="err-review-task" data-id="${e.id}">Criar tarefa de revisão</button>`:''}<button class="sm ghost" data-act="err-edit" data-id="${e.id}" data-a="${a}">Editar</button><button class="sm ghost danger" data-act="err-del" data-id="${e.id}">Excluir</button></div></div>`}).join(''):'<p class="muted">Nenhum erro anotado ainda.</p>'}</div>`;
}

/* Conquistas */
/* Extras: notas e faltas */
function gradeForm(sid,g){
  modal(g?'Editar avaliação':'Nova avaliação',[
    {name:'name',label:'Avaliação',required:true,value:g?g.name:'',ph:'Ex.: Prova 1'},
    {name:'weight',label:'Peso',type:'number',min:1,required:true,value:g?g.weight:1,hint:'Use o peso do plano de ensino. Pode ser 1, 2, 3 ou a porcentagem.'},
    {name:'score',label:'Nota (deixe vazio se ainda não saiu)',type:'number',min:0,value:g&&g.score!=null?g.score:''}
  ],'Salvar',v=>{const o={name:v.name,weight:Math.max(1,parseFloat(v.weight)||1),score:v.score===''?null:parseFloat(String(v.score).replace(',','.'))};const s=subj(sid);s.grades=s.grades||[];if(g)Object.assign(g,o);else s.grades.push({id:uid(),...o});persist();render()});
}
function absForm(s){
  modal('Faltas de '+s.name,[
    {name:'abs',label:'Faltas até agora',type:'number',min:0,value:s.absences||0},
    {name:'lim',label:'Limite de faltas (opcional)',type:'number',min:0,value:s.absLimit||'',hint:'Costuma ser 25% da carga horária. Ex.: 60 h, 15 faltas, se cada aula for 1 h.'}
  ],'Salvar',v=>{s.absences=Math.max(0,parseInt(v.abs)||0);s.absLimit=Math.max(0,parseInt(v.lim)||0);persist();render()});
}
function vExtras(){
  const subs=S.subjects.filter(s=>s.area==='uni');
  if(!subs.length)return '<div class="empty"><h3>Cadastre suas disciplinas primeiro</h3><p>Notas, média e faltas ficam dentro de cada disciplina da Universidade.</p><div class="row" style="justify-content:center;margin-top:12px"><button class="pri" data-act="go" data-id="universidade">Ir para Universidade</button></div></div>';
  return `<p class="muted" style="margin-bottom:14px">Controle de notas, média e faltas das disciplinas da faculdade.</p><div class="stack">${subs.map(s=>{
    const g=gradeSum(s),{ab,lim,rest}=attendance(s);
    const msg=g.cur==null?'Nenhuma nota lançada ainda.':g.left<=0?`Média final <b>${f1(g.cur)}</b>. ${g.cur>=g.avg?'Aprovado na média.':'Abaixo da média de aprovação.'}`:g.need<=0?`Média parcial <b>${f1(g.cur)}</b>. Você já garantiu a média ${f1(g.avg)}.`:g.need>10?`Média parcial <b>${f1(g.cur)}</b>. Nem a nota máxima nas próximas avaliações alcança a média ${f1(g.avg)}.`:`Média parcial <b>${f1(g.cur)}</b>. Falta tirar <b>${f1(g.need)}</b> em média no restante para chegar a ${f1(g.avg)}.`;
    return `<div class="card" style="border-left:6px solid ${esc(s.color)}"><div class="row sb"><h3>${esc(s.name)}</h3><button class="sm" data-act="grade-add" data-id="${s.id}">Nova avaliação</button></div>
    <p style="margin:8px 0" class="small">${msg}</p>
    ${(s.grades||[]).map(x=>`<div class="item"><div class="t"><b>${esc(x.name)}</b> <span class="tag">peso ${x.weight}</span></div><div class="row"><span class="tag ${x.score==null?'':'con'}">${x.score==null?'a lançar':f1(x.score)}</span><button class="sm ghost" data-act="grade-edit" data-id="${s.id}" data-x="${x.id}">Editar</button><button class="sm ghost danger" data-act="grade-del" data-id="${s.id}" data-x="${x.id}">Excluir</button></div></div>`).join('')}
    <div class="row sb" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)"><div><b>Faltas:</b> ${ab}${lim?' de '+lim:''} ${lim?(rest<0?'<span class="tag warn">limite estourado</span>':rest<=2?`<span class="tag gold">restam ${rest}</span>`:`<span class="tag">restam ${rest}</span>`):'<span class="small muted">sem limite definido</span>'}</div><div class="row"><button class="sm" data-act="abs-plus" data-id="${s.id}">+1 falta</button><button class="sm ghost" data-act="abs-edit" data-id="${s.id}">Editar</button></div></div></div>`}).join('')}</div>`;
}
/* Guia */
function vGuia(){
  const q=(t,b)=>`<details class="card"><summary>${t}</summary><p>${b}</p></details>`;
  return `<p class="muted" style="margin-bottom:14px">Um resumo de como usar cada parte do painel.</p><div class="stack">
  ${q('Como começar','Em <b>Universidade</b> e <b>Concurso</b>, toque em Adicionar para criar disciplinas e matérias. Dentro de cada uma, use <b>Adicionar conteúdos</b> e cole a lista, um por linha. Se quiser só conhecer, use <b>Carregar dados de exemplo</b> em Backup de dados.')}
  ${q('Visão geral','Selecione um dia na faixa semanal para atualizar a agenda. A <b>Próxima missão</b> prioriza atividades atrasadas, próximos prazos, revisões e conteúdos planejados. Use <b>Personalizar painel</b> para reorganizar os cartões.')}
  ${q('Período de cada tarefa','Cada disciplina ou matéria tem um período preferido (manhã, tarde ou noite), definido ao editar. As atividades com prazo também têm o seu. É só uma forma de organizar o dia.')}
  ${q('Onde parei','Em qualquer tarefa ou conteúdo, toque em <b>Onde parei</b> e informe o minuto da aula, a página do material ou a questão da lista. A barra mostra o quanto falta para terminar.')}
  ${q('Revisão espaçada','Ao marcar <b>Estudei hoje</b>, o app agenda a primeira revisão. Em cada revisão você avalia como Esqueci, Difícil, Bom ou Fácil, e o próximo intervalo se ajusta. Com data de prova, as revisões terminam um dia antes.')}
  ${q('Concurso sem edital','Deixe a data em branco. O app usa só o espaçamento de revisões. O <b>Edital</b> pondera o progresso por pesos e o <b>Ciclo</b> divide o tempo entre as matérias.')}
  ${q('Notas, média e faltas','Em <b>Notas e frequência</b>, lance as avaliações com peso. O app calcula a média parcial e quanto falta tirar. Defina o limite de faltas para receber o aviso.')}
  ${q('Agenda e planejamento','Cadastre intervalos em Disponibilidade semanal. Em Agenda, gere sugestões, revise os horários e aceite os blocos desejados.')}
  ${q('MeuGuru e contas de IA','Organize atividades no Kanban e mantenha as contas agrupadas por ferramenta. Confirme liberações, saques e recebimentos em Ganhos e recebimentos.')}
  ${q('Finanças','Configure saldos iniciais, cartões ou caixinhas com os valores que você informar. Concilie recebimentos confirmados com uma conta bancária.')}
  ${q('Treinos e hábitos','Cadastre exercícios, organize os planos e registre o treino ao finalizar. A tabela semanal de hábitos aceita registros parciais.')}
  ${q('Privacidade','Os dados do navegador e os backups locais não são criptografados pelo aplicativo. O modo visual oculta valores nas páginas. Os valores permanecem nos formulários, arquivos exportados e dados armazenados.')}
  ${q('Salvamento','Os dados ficam neste navegador. Em <b>Backup de dados</b>, você pode exportar e restaurar cópias.')}
  </div>`;
}
function demo(){
  if (personalState) return;
  const t=today(),mk=(n,studiedAgo,next,ease,k)=>({id:uid(),name:n,url:'',studied:studiedAgo==null?null:addDays(t,-studiedAgo),rev:next!=null?{n:k||0,ease:ease||2.3,interval:Math.max(1,studiedAgo||1),next:addDays(t,next)}:null,revs:[]});
  const mkS=(area,name,color,exam,topics,links)=>({id:uid(),area,name,color,exam:exam||'',topics,links:links||[]});
  const calc=mkS('uni','Cálculo II','#2D5BE3',addDays(t,24),[mk('Integrais por partes',5,0,2.3,1),mk('Integrais trigonométricas',3,2),mk('Séries numéricas',null),mk('Teste da razão',null)],[{id:uid(),title:'Playlist de Cálculo II',url:'https://www.youtube.com',kind:'Videoaula'}]);
  const fis=mkS('uni','Física II','#D9772B',addDays(t,31),[mk('Lei de Gauss',2,1),mk('Potencial elétrico',null),mk('Capacitores',null)]);
  const port=mkS('con','Português','#C73E7A','',[mk('Concordância verbal',7,-1,2.1,2),mk('Crase',4,3,2.5,1),mk('Regência',null)]);
  const rl=mkS('con','Raciocínio Lógico','#0E8AA8','',[mk('Proposições',6,0,2.3,1),mk('Tabela-verdade',null),mk('Diagramas lógicos',null)]);
  const dc=mkS('con','Direito Constitucional','#7A4FD6','',[mk('Direitos fundamentais',1,2),mk('Organização do Estado',null)]);
  port.weight=5;rl.weight=3;dc.weight=4;port.topics[0].weight=5;
  const example={...emptyState(),dashboard:structuredClone(S.dashboard),sidebarCollapsed:S.sidebarCollapsed,demo:true,cycleStart:addDays(t,-3),
    errors:[{id:uid(),area:'con',subj:port.id,date:addDays(t,-2),topic:'Crase',what:'Uso de crase antes de pronome possessivo',why:'Confundi conceitos',fix:'Rever regra de crase com possessivos femininos',resolved:false},{id:uid(),area:'con',subj:rl.id,date:addDays(t,-1),topic:'Tabela-verdade',what:'Negação de proposição composta',why:'Erro de atenção',fix:'',resolved:false},{id:uid(),area:'uni',subj:calc.id,date:addDays(t,-3),topic:'Integral por partes',what:'Escolha errada de u e dv',why:'Não sabia o conteúdo',fix:'Regra LIATE e 5 exercícios',resolved:true}],
    mocks:[{id:uid(),date:addDays(t,-6),name:'Simulado 1',banca:'FGV',total:40,correct:24,minutes:120,limit:180},{id:uid(),date:addDays(t,-2),name:'Simulado 2',banca:'Cebraspe',total:40,correct:29,minutes:150,limit:180}],
    settings:{...S.settings,displayName:''},subjects:[calc,fis,port,rl,dc],
    tasks:[{id:uid(),area:'uni',subj:calc.id,title:'Lista 4 de integrais',due:addDays(t,2),notes:'Entregar impressa',done:false},{id:uid(),area:'uni',subj:fis.id,title:'Relatório do laboratório',due:addDays(t,9),notes:'',done:false},{id:uid(),area:'con',subj:port.id,title:'Simulado de Português',due:addDays(t,5),notes:'',done:false}],
    sessions:[[6,'uni',calc,90],[5,'con',port,120],[4,'con',rl,60],[3,'uni',fis,45],[3,'con',port,90],[2,'uni',calc,100],[1,'con',dc,150],[1,'uni',calc,40],[0,'con',rl,45]].map(x=>({id:uid(),date:addDays(t,-x[0]),area:x[1],subj:x[2].id,min:x[3]})),
    questions:[[5,'con',port,20,14],[4,'con',rl,15,8],[2,'uni',calc,10,7],[1,'con',dc,25,21],[0,'con',rl,10,6]].map(x=>({id:uid(),date:addDays(t,-x[0]),area:x[1],subj:x[2].id,total:x[3],correct:x[4],banca:x[1]==='con'?(x[2]===port?'FGV':'Cebraspe'):''}))};
  calc.period='manha';fis.period='tarde';port.period='manha';rl.period='tarde';dc.period='noite';
  calc.topics[1].mark={kind:'video',at:32,total:70};port.topics[1].mark={kind:'page',at:48,total:120};
  example.tasks[0].mark={kind:'list',at:7,total:20};
  example.tasks.push({id:uid(),area:'uni',subj:fis.id,title:'Exercícios de Lei de Gauss',due:today(),notes:'',done:false,period:'noite',mark:{kind:'list',at:7,total:20}});
  calc.grades=[{id:uid(),name:'Prova 1',weight:1,score:6.5},{id:uid(),name:'Prova 2',weight:1,score:null}];calc.absences=4;calc.absLimit=15;
  fis.grades=[{id:uid(),name:'Prova 1',weight:2,score:8},{id:uid(),name:'Prova final',weight:3,score:null}];fis.absences=2;fis.absLimit=12;
  example.academics=migrateAcademics(example.subjects);
  personalState = {state:S,status:$sync.textContent};
  showState(example);
  setSync('Demonstração temporária');
}

/* ---------- views ---------- */
function goalCard(a){
  const goal=a==='uni'?S.settings.uniGoal:S.settings.conGoal,done=minutesOn(today(),a),p=Math.min(100,pct(done,goal));
  let sub='';
  if(a==='uni'){
    const ex=S.subjects.filter(s=>s.area==='uni'&&s.exam&&s.exam>=today()).sort((x,y)=>x.exam.localeCompare(y.exam))[0];
    sub=ex?`Próxima prova: <b>${esc(ex.name)}</b>, ${fmt(ex.exam)} (${rel(ex.exam)})`:'Nenhuma prova cadastrada.';
  }else{
    const d=S.settings.conDate;
    sub=d&&d>=today()?`Prova em <b>${fmt(d)}</b> (${rel(d)})`:'Sem edital ainda, estudando pré-edital.';
    const nc=nextCycle();if(nc)sub+=`<br>Próxima do ciclo: <b>${esc(nc.s.name)}</b> (faltam ${hm(nc.left)})`;
  }
  return `<div class="card ${a}"><div class="row sb"><h2>${esc(areaName(a))}</h2><span class="tag ${a}">meta diária ${hm(goal)}</span></div>
  <div class="big" style="margin-top:8px">${hm(done)} <span class="muted small" style="font-weight:400">de ${hm(goal)}</span></div>
  <div class="bar" style="margin:8px 0 10px"><i style="width:${p}%;background:var(--${a})"></i></div>
  <p class="small muted">${sub}</p>
  <div class="row" style="margin-top:12px"><button class="sm ${a}" data-act="log-time" data-a="${a}">Registrar tempo</button><button class="sm" data-act="log-q" data-a="${a}">Registrar questões</button></div></div>`;
}
function reviewRow(x){
  const t=x.t,s=x.s,late=diff(today(),nextReview(t,s));
  const btn=(r,l)=>`<button data-act="review" data-id="${t.id}" data-r="${r}">${l} · ${plan(t,s,r).it}d</button>`;
  return `<div class="item"><div class="t"><span class="dot" style="background:${esc(s.color)}"></span><b>${esc(t.name)}</b><div class="small muted">${esc(s.name)} · ${esc(areaName(s.area))}${late>0?` · <span style="color:var(--warn)">atrasada ${late} dia${late>1?'s':''}</span>`:''}</div></div><div class="rate">${btn(0,'Esqueci')}${btn(1,'Difícil')}${btn(2,'Bom')}${btn(3,'Fácil')}</div></div>`;
}
function focusCard(){
  if(P){
    const left=Math.max(0,Math.ceil((P.remaining??(P.end-Date.now()))/1000)),s=subj(P.subj);
    return `<div class="card"><h2>${P.mode==='focus'?'Foco em andamento':'Pausa'}</h2><div class="big" style="font-size:2.6rem;margin:6px 0" data-clock>${pad(Math.floor(left/60))}:${pad(left%60)}</div><p class="muted small">${esc(areaName(P.area))}${s?' · '+esc(s.name):''}</p><div class="row" style="margin-top:10px"><button class="sm" data-act="pomo-pause">${P.remaining===undefined?'Pausar':'Continuar'}</button><button class="pri" data-act="pomo-stop">${P.mode==='focus'?'Encerrar e registrar o tempo':'Pular pausa'}</button></div></div>`;
  }
  const subs=S.subjects.filter(s=>s.area===focusSel.area);
  return `<div class="card"><h2>Cronômetro de foco</h2><p class="muted small" style="margin:4px 0 12px">${S.settings.focus} min de foco e ${S.settings.brk} de pausa. O tempo entra direto na meta do dia.</p>
  <div class="fields"><div><label for="fa">Trilha</label><select id="fa" data-act="focus-area"><option value="uni"${focusSel.area==='uni'?' selected':''}>Universidade</option><option value="con"${focusSel.area==='con'?' selected':''}>${esc(areaName('con'))}</option></select></div>
  <div><label for="fs">${focusSel.area==='uni'?'Disciplina':'Matéria'}</label><select id="fs" data-act="focus-subj"><option value="">Qualquer</option>${subs.map(s=>`<option value="${s.id}"${focusSel.subj===s.id?' selected':''}>${esc(s.name)}</option>`).join('')}</select></div>
  ${focusSel.subj?`<div><label for="ft">Conteúdo</label><select id="ft" data-act="focus-topic"><option value="">Qualquer</option>
    ${(subj(focusSel.subj)?.topics||[]).map(t=>`<option value="${esc(t.id)}"${focusSel.topic===t.id?' selected':''}>${esc(t.name)}</option>`).join('')}</select></div>`:''}</div>
  <div class="row" style="margin-top:12px"><button class="pri" data-act="pomo-start">Iniciar foco</button></div></div>`;
}
function taskRow(k,showArea){
  const s=subj(k.subj),n=diff(k.due,today()),col=s?s.color:'#7C8798',pn=(PERIODS.find(p=>p[0]===k.period)||[])[1];
  const tag=k.done?'<span class="tag">feita</span>':n<0?`<span class="tag warn">atrasada ${-n}d</span>`:n<=2?`<span class="tag gold">${rel(k.due)}</span>`:`<span class="tag">${fmt(k.due)}</span>`;
  return `<div class="item"><div class="t"><label style="display:flex;gap:10px;align-items:flex-start;font-weight:500;margin:0"><input type="checkbox" style="margin-top:5px" data-act="task-toggle" data-id="${k.id}"${k.done?' checked':''}><span><b${k.done?' style="text-decoration:line-through;color:var(--muted)"':''}>${esc(k.title)}</b><span class="small muted" style="display:block">${s?`<span class="dot" style="background:${esc(col)}"></span>${esc(s.name)} · `:''}${showArea?esc(areaName(k.area))+' · ':''}entrega ${fmtFull(k.due)}${k.time?' · '+esc(k.time):''}${k.status?' · '+esc(k.status):''}${pn?' · '+pn:''}${k.notes?' · '+esc(k.notes):''}</span>${markBar(k.mark,col)}</span></label></div><div class="row">${tag}<button class="sm ghost" data-act="mark" data-id="${k.id}">Onde parei</button><button class="sm ghost" data-act="task-edit" data-id="${k.id}" data-a="${k.area}">Editar</button><button class="sm ghost danger" data-act="task-del" data-id="${k.id}">Excluir</button></div></div>`;
}
function todayItems(date, plans, reviews) {
  const period = subject => subject?.period || '';
  const items = reviews.map(({ t, s }) => ({
    kind: 'rev', id: t.id, t, s, title: t.name, date: nextReview(t, s), period: period(s), due: true, area:s.area
  }));
  for (const { t, s } of topicsAll()) {
    if (t.revs?.some(review => review.date === date)) items.push({ kind: 'rev', id: t.id, t, s, title: t.name, period: period(s), done: true });
    if (t.studied === date) items.push({ kind: 'study', id: t.id, t, s, title: t.name, period: period(s), done: true });
  }
  for (const { t, s } of plans[date] || []) {
    items.push({ kind: 'study', id: t.id, t, s, title: t.name, date: s.exam, period: period(s) });
  }
  const cycle = nextCycle();
  if (cycle) items.push({ kind: 'cycle', id: cycle.s.id, s: cycle.s, title: 'Estudar ' + cycle.s.name,
    detail: 'Faltam ' + hm(cycle.left), period: period(cycle.s) });
  for (const k of S.tasks) {
    if ((k.done && k.doneAt === date) || (!k.done && k.due <= date)) {
      const s = subj(k.subj);
      items.push({ kind: 'task', id: k.id, k, s, area:k.area, title: k.title, date: k.due, time:k.time, period:k.time?(k.time<'12:00'?'manha':k.time<'18:00'?'tarde':'noite'):k.period || period(s), done: k.done });
    }
  }
  return items;
}

function agendaRow(item) {
  const col = item.area === 'work' ? '#6C4187' : item.s?.color || '#386075';
  const glyph = { lesson:'cal', planned:'clock', workout:'activity', habit:'check', manual:'cal', session:'clock', mock:'file', rev: 'repeat', study: 'play', task: 'file', cycle: 'target', exam: 'cal', finance:'wallet', 'personal-finance':'wallet', work:'briefcase', correction:'repeat' }[item.kind];
  let action = '';
  if (item.kind === 'personal-finance') action = `<button type="button" class="sm" data-pf="calendar-link" data-id="${item.date}">Ver calendário pessoal</button>`;
  else if (item.kind === 'finance') action = `<button type="button" class="sm" data-fin="calendar-link" data-id="${item.date}">Ver calendário financeiro</button>`;
  else if (item.done) action = `<span class="okb" role="img" aria-label="Concluído">${icon('check',16)}</span>`;
  else if (item.area === 'work') action = `<button class="sm" data-mg="details" data-id="${item.activityId}">Abrir</button>`;
  else if (item.kind === 'rev' && item.due) action = `<button class="sm" data-act="review-one" data-id="${item.id}">Revisar</button>`;
  else if (item.kind === 'cycle') action = `<button class="sm" data-act="cycle-focus" data-id="${item.id}">Iniciar foco</button>`;
  else if (item.kind === 'task' || item.kind === 'study') {
    action = `<button class="sm pri" data-act="${item.kind === 'task' ? 'task-done' : 'studied'}" data-id="${item.id}">Concluir</button>`;
  }
  const mark = item.k?.mark || item.t?.mark;
  const markButton = !item.done && (item.t || item.k) ? `<button class="sm ghost" data-act="mark" data-id="${item.id}">Onde parei</button>` : '';
  return `<div class="ti${item.done ? ' done' : ''}"><span class="bub" style="background:${tint(col)};color:${esc(col)}">${icon(glyph||'cal',18)}</span><div class="t"><b>${esc(item.title)}</b><div class="small muted">${esc([eventDetails(item), item.finish?'até '+item.finish:'', item.detail].filter(Boolean).join(' · '))}</div>${markBar(mark,col)}</div><div class="row">${markButton}${action}</div></div>`;
}

function periodBlocks(items) {
  if (!items.length) return '<div class="agenda-empty"><span class="dash-icon">' + icon('cal', 24) + '</span><p>Nenhum compromisso para este dia.</p><a class="quiet-link" href="#calendario">Abrir agenda integrada</a></div>';
  const periods = [...PERIODS, ['', 'Sem período definido']];
  return periods.map(([key, label]) => {
    const matching = items.filter(item => (item.period || '') === key);
    return matching.length ? `<section class="per"><h3 class="perh">${label}</h3>${matching.map(agendaRow).join('')}</section>` : '';
  }).join('');
}

const agendaAreas=new Set(['uni','con']);
const excludedMissions=new Set();
function vHoje() {
  const date = today(), reviews = dueList(), plans = planMap();
  const firstUse=S.settings.setup==='open'&&!personalState&&!S.subjects.length&&!S.work.activities.length&&!S.personal.accounts.length&&!S.life.habits.length;
  return (firstUse?'<section class="card row sb"><a href="#primeiro-uso">Configurar a Minha Central</a><button class="sm" data-act="setup-skip">Agora não</button></section>':'')+dashboardView({
    state: S, demoSession: Boolean(personalState), date, selected: dashboardDate, events: events(), reviews, plans,
    todayItems: () => todayItems(date, plans, reviews), renderItems: periodBlocks,
    focusCard, markBar, achievements: achievementViews.achData(), streak: streak(), expandedIndicators, agendaAreas, excludedMissions
  });
}
function subjectCard(s){
  const n=s.topics.length,done=s.topics.filter(t=>t.studied).length,due=s.topics.filter(t=>isDue(t,s)).length,ex=examOf(s);
  return `<button class="card" data-act="open" data-id="${s.id}" style="text-align:left;border-left:6px solid ${esc(s.color)}"><div class="row sb"><h3>${esc(s.name)}</h3>${due?`<span class="tag warn">${due} p/ revisar</span>`:''}</div>
  <div class="bar" style="margin:10px 0 6px"><i style="width:${pct(done,n)}%;background:${esc(s.color)}"></i></div>
  <p class="small muted">${done} de ${n} conteúdos estudados · ${hm(weekMin(s.id))} nos últimos 7 dias</p>
  <p class="small" style="margin-top:4px">${ex?`Prova ${fmt(ex)} (${rel(ex)})`:'<span class="muted">Sem data de prova</span>'}</p></button>`;
}
function vArea(a, panel = 'main'){
  if(selSubj){const s=subj(selSubj);if(s&&s.area===a)return vSubject(s);selSubj=null}
  const tabs=a==='uni'?[['main','Disciplinas'],['plan','Plano até a prova'],['err','Caderno de erros']]:[['main','Matérias'],['edital','Edital'],['ciclo','Ciclo de estudos'],['mock','Simulados e bancas'],['err','Caderno de erros']];
  if(!tabs.some(t=>t[0]===panel))panel='main';
  const nv=`<div class="row" style="margin-bottom:16px">${tabs.map(t=>`<button class="sm${panel===t[0]?' pri':''}" data-act="sub" data-a="${a}" data-id="${t[0]}">${t[1]}</button>`).join('')}</div>`;
  const body=panel==='plan'?vPlan():panel==='edital'?vEdital():panel==='ciclo'?vCiclo():panel==='mock'?vMock():panel==='err'?vErr(a):vAreaMain(a);
  return nv+body;
}
function vAreaMain(a){
  const subs=a==='uni'?academics.selected():S.subjects.filter(s=>s.area===a),tasks=S.tasks.filter(k=>k.area===a).sort((x,y)=>(x.done-y.done)||x.due.localeCompare(y.due));
  const W=a==='uni'?'disciplina':'matéria';
  let h=(a==='uni'?academics.semesterSelect()+`<p class="small">Próximas avaliações · <a href="#provas">${S.academics.assessments.filter(item=>item.status==='Agendada'&&item.date>=today()&&subs.some(s=>s.id===item.subject)).length} agendada(s) para o recorte selecionado</a></p>`:'')+`<div class="grid" style="margin-bottom:16px;align-items:start">${goalCard(a)}`;
  if(a==='con'){
    const d=S.settings.conDate;
    h+=`<div class="card con"><h2>Situação do edital</h2><p style="margin:8px 0 12px">${d?`Prova marcada para <b>${fmtFull(d)}</b> (${rel(d)}). As revisões passam a terminar antes dessa data.`:'Edital ainda não saiu. Seguindo no modo pré-edital: sem data, com revisões espaçadas normais.'}</p><div class="row"><button class="sm" data-act="con-date">${d?'Alterar data':'Informar data da prova'}</button>${d?'<button class="sm ghost" data-act="con-nodate">Voltar para sem data</button>':''}</div></div>`;
  }
  h+=`</div><div class="row sb" style="margin-bottom:10px"><h2>${a==='uni'?'Disciplinas':'Matérias'}</h2><button class="pri sm" data-act="add-subj" data-a="${a}">Adicionar ${W}</button></div>`;
  h+=subs.length?`<div class="grid">${subs.map(subjectCard).join('')}</div>`:`<div class="empty"><h3>Nenhuma ${W} cadastrada</h3><p>Adicione a primeira e depois cadastre os conteúdos dentro dela.</p></div>`;
  return h + tasksCard(a,tasks);
}
function tasksCard(a,tasks = S.tasks.filter(task => task.area === a).sort((x,y)=>(x.done-y.done)||x.due.localeCompare(y.due))) {
  return `<div class="card" style="margin-top:20px"><div class="row sb"><h2>${a==='uni'?'Atividades acadêmicas':'Tarefas e simulados'}</h2><button class="sm" data-act="task-add" data-a="${a}">Nova atividade</button></div>${tasks.length?tasks.map(k=>taskRow(k,false)).join(''):'<p class="muted small" style="margin-top:10px">Nenhuma atividade cadastrada. Anote aqui o que for passado, com o prazo.</p>'}</div>`;
}
function academicDeadlines() {
  const ids=new Set(academics.selected().map(item=>item.id));
  const exams = academicAgenda(S,today(),today()).filter(event => event.kind === 'exam' && event.area === 'uni' && !event.done && ids.has(event.s?.id) && event.date >= today()).sort((a,b) => a.date.localeCompare(b.date));
  const selected=new Set(academics.selected().map(item=>item.id));
  const tasks=S.tasks.filter(item=>item.area==='uni'&&(!item.subj||selected.has(item.subj))).sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due));
  return academics.semesterSelect()+tasksCard('uni',tasks) + `<section class="card" style="margin-top:16px"><h2>Próximas provas</h2>${exams.length ? exams.map(agendaRow).join('') : '<p class="muted">Nenhuma prova agendada.</p>'}</section>`;
}
function topicRow(s,t){
  const link=safeUrl(t.url)?`<a class="small" href="${esc(safeUrl(t.url))}" target="_blank" rel="noopener">abrir aula</a>`:'';
  let st,act='';
  if(!t.studied){st='<span class="tag">não estudado</span>';act=`<button class="sm ${s.area}" data-act="studied" data-id="${t.id}">Estudei hoje</button>`}
  else{
    const dueNow=isDue(t,s);
    const next=nextReview(t,s);
    const scheduled=next && (!topicExam(t,s) || topicExam(t,s)>today());
    st=`<span class="tag ${dueNow?'warn':s.area}">${dueNow?'revisar agora':scheduled?(next===today()?'revisada hoje':'próxima revisão '+fmt(next)):'sem revisão agendada'}</span>`;
    act=dueNow?`<div class="rate">${[[0,'Esqueci'],[1,'Difícil'],[2,'Bom'],[3,'Fácil']].map(r=>`<button data-act="review" data-id="${t.id}" data-r="${r[0]}">${r[1]} · ${plan(t,s,r[0]).it}d</button>`).join('')}</div>`:`<span class="small muted">${scheduled?rel(next):''}</span>`;
  }
  return `<div class="item"><div class="t"><b>${esc(t.name)}</b> ${link}<div class="small muted">${t.studied?'Estudado em '+fmtFull(t.studied)+' · '+((t.rev&&t.rev.n)||0)+' revisões feitas':'Ainda não estudado'}</div>${markBar(t.mark,s.color)}</div><div class="row">${st}${act}<button class="sm ghost" data-act="mark" data-id="${t.id}">Onde parei</button><button class="sm ghost" data-act="topic-edit" data-id="${t.id}">Editar</button><button class="sm ghost danger" data-act="topic-del" data-id="${t.id}">Excluir</button></div></div>`;
}
function vSubject(s){
  const n=s.topics.length,done=s.topics.filter(t=>t.studied).length,due=s.topics.filter(t=>isDue(t,s)).length;
  const q=acc(S.questions.filter(x=>x.subj===s.id)),ex=examOf(s),tot=S.sessions.filter(x=>x.subj===s.id).reduce((a,x)=>a+x.min,0);
  let h=`<div class="row sb" style="margin-bottom:14px"><button class="sm" data-act="back">← ${esc(areaName(s.area))}</button><div class="row"><button class="sm" data-act="subj-edit" data-id="${s.id}">Editar</button><button class="sm danger" data-act="subj-del" data-id="${s.id}">Excluir</button></div></div>
  <div class="row" style="margin-bottom:14px"><span class="dot" style="background:${esc(s.color)};width:16px;height:16px"></span><h2 style="font-size:1.5rem">${esc(s.name)}</h2>${ex?`<span class="tag ${diff(ex,today())<=7?'gold':''}">prova ${fmt(ex)} (${rel(ex)})</span>`:''}</div>
  <div class="tiles" style="margin-bottom:16px"><div class="tile"><div class="big">${done}/${n}</div><div class="small muted">conteúdos estudados</div></div><div class="tile"><div class="big">${due}</div><div class="small muted">revisões pendentes</div></div><div class="tile"><div class="big">${q.t?q.p+'%':'—'}</div><div class="small muted">acertos (${q.t} questões)</div></div><div class="tile"><div class="big">${hm(tot)}</div><div class="small muted">tempo total</div></div></div>
  <div class="row" style="margin-bottom:16px"><button class="${s.area}" data-act="topics-add" data-id="${s.id}">Adicionar conteúdos</button><button data-act="log-time" data-a="${s.area}" data-id="${s.id}">Registrar tempo</button><button data-act="log-q" data-a="${s.area}" data-id="${s.id}">Registrar questões</button><button data-act="link-add" data-id="${s.id}">Adicionar link</button></div>
  <div class="grid" style="align-items:start"><div class="card" style="grid-column:1/-1"><h2>Conteúdos</h2>${n?s.topics.map(t=>topicRow(s,t)).join(''):'<p class="muted" style="margin-top:10px">Nenhum conteúdo ainda. Use "Adicionar conteúdos" e cole uma lista com um item por linha.</p>'}</div>
  <div class="card" style="grid-column:1/-1"><h2>Videoaulas e links</h2>${s.links.length?s.links.map(l=>`<div class="item"><div class="t"><span class="tag">${esc(l.kind)}</span> <a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.title)}</a><div class="small muted" style="overflow-wrap:anywhere">${esc(l.url)}</div></div><button class="sm ghost danger" data-act="link-del" data-id="${s.id}" data-x="${l.id}">Remover</button></div>`).join(''):'<p class="muted" style="margin-top:10px">Guarde aqui as playlists, PDFs e sites desta matéria.</p>'}</div></div>`;
  return h + academics.subjectPanel(s);
}
const state = () => S;
const eventsBetween=(from,to)=>[
  ...academicEvents(S,nextReview),...academicAgenda(S,from,to),...workEvents(S.work),...financeAgenda(S.work,S.finance),
  ...personalEvents(S.personal,today(),to,from),...routineEvents(S.routine,from,to),...lifeEvents(S.life,from,to)
].filter(item=>item.date>=from&&item.date<=to);
const events = () => {
  const [from,to]=[dashboardDate,today(),ymd(new Date(calY,calM,15))].sort().filter((_,index,list)=>index===0||index===list.length-1);
  const start=addDays(from,-35),finish=addDays(to,35);
  const otherAcademic=[...academicEvents(S,nextReview),...academicAgenda(S,today(),today()).filter(item=>item.kind==='exam')];
  return [...eventsBetween(start,finish),...otherAcademic.filter(item=>item.date<start||item.date>finish)];
};
function routineCandidates(from,to){
  const available=eventsBetween(addDays(from,-90),to);
  const workouts=available.filter(item=>item.kind==='workout'&&!item.done&&!item.time&&item.date>=from&&item.date<=to);
  const eligible=available.filter(item=>!item.done&&['task','work','correction','rev'].includes(item.kind));
  return [...eligible.map(item=>({
    id:item.kind+':'+item.id, title:item.title, area:item.area, subject:item.s?.id, topic:item.t?.id,
    due:item.date,deadline:item.time,duration:Number(item.k?.estimate)||25,period:item.period,
    priority:item.k?.priority==='Alta'||item.date<from?3:1,reason:item.kind==='rev'?'Revisão programada':'Prazo em '+fmt(item.date)
  })),...S.subjects.flatMap(s=>s.topics.filter(t=>!t.studied).map(t=>({
    id:'topic:'+t.id,title:t.name+' · '+s.name,area:s.area,subject:s.id,topic:t.id,due:topicExam(t,s),duration:t.estimate||25,
    period:s.period,priority:t.weight||3,reason:'Conteúdo pendente'
  }))),...workouts.map(item=>({id:item.id,title:item.title,area:'life',from:item.date,due:item.date,duration:Number.parseInt(item.detail)||25,reason:'Treino programado'}))];
}
function commitProfessional(patch) {
  const next = { ...S, ...patch };
  if (patch.finance) {
    next.personal = structuredClone(next.personal);
    syncReceipts(next.personal,next.finance);
  }
  if (personalState) {
    migrate(next);
    S = next;
    return false;
  }
  try {
    storage.save(next);
    S = next;
    setSync('Salvo neste navegador');
  } catch (error) {
    setSync('Falha ao salvar. Confira os dados.');
    throw error;
  }
}
const academics=createAcademic({state,render,confirm:confirmBox,update:mutate=>{const next=structuredClone(S.academics);const subjects=structuredClone(S.subjects);const settings=structuredClone(S.settings);mutate({academics:next,subjects,settings});commitProfessional({academics:next,subjects,settings});render();}});
const life=createLife({state,render,update:mutate=>{const next=structuredClone(S.life);mutate(next);commitProfessional({life:next});render();}});
const routine=createRoutine({state,render,events:eventsBetween,candidates:routineCandidates,
  update:mutate=>{const next=structuredClone(S.routine);mutate(next);commitProfessional({routine:next});render();},
  focus:block=>{if(P)return;startPomo(block.area,block.subject,block.topic,block.id);}
});
const professional = createWork({ state, route: () => tab, render, commit: work => commitProfessional({work}) });
const personalFinance = createPersonal({state,render,commit:commitProfessional});
const financial = createFinance({ state, render, commit: commitProfessional, refresh: professional.refreshDetails });
const vCal = calendarioView({ events, areaName, minutesOn, MESES, financeTypes: () => S.finance.preferences.agenda });
const vProg = progressoView({ state, minutesOn, areaName, streak, acc });
const achievementViews = conquistasView({ state, streak });
const { vConq } = achievementViews;
const unlockedAchievements = () => new Set(achievementViews.achData().filter(item => item.ok).map(item => item.n));
let knownAchievements = unlockedAchievements();
const { vSet, backupView } = configuracoesView({ state, isDemo: () => Boolean(personalState) });

const studyRoutes = {
  plano: ['uni','plan'], 'erros-universidade': ['uni','err'],
  edital: ['con','edital'], ciclo: ['con','ciclo'], simulados: ['con','mock'], 'erros-concurso': ['con','err']
};
const studyLinks = {
  uni: { main: 'universidade', plan: 'plano', err: 'erros-universidade' },
  con: { main: 'concurso', edital: 'edital', ciclo: 'ciclo', mock: 'simulados', err: 'erros-concurso' }
};
const routes = {
  ...Object.fromEntries(Object.keys(lifeRoutes).map(id=>[id,()=>life.view(id)])),
  ...Object.fromEntries(Object.keys(routineRoutes).map(id=>[id,()=>routine.view(id)])),
  ...Object.fromEntries(Object.keys(academicRoutes).map(id=>[id,()=>academics.view(id)])),
  'desempenho-universidade':()=>academicPerformance('uni'), 'desempenho-concurso':()=>academicPerformance('con'),
  'primeiro-uso':()=>`<section class="card mg-section"><h2>Configuração inicial</h2><p>Configure os módulos no seu ritmo.</p>
    <div class="row">${[['ajustes','Nome e metas'],['semestres','Universidade, curso e semestre'],['universidade','Disciplinas'],['concurso','Matérias'],
    ['minha-rotina','Disponibilidade semanal'],['financeiro','PicPay, cartão e orçamento'],['ganhos','Metas profissionais'],['treinos','Treinos'],['habitos','Hábitos']]
      .map(([route,label])=>`<a class="btn sm" href="#${route}">${label}</a>`).join('')}</div>
    <button class="sm" data-act="setup-skip">Concluir ou ignorar</button></section>`,
  hoje: vHoje, universidade: () => vArea('uni', 'main'), concurso: () => vArea('con', 'main'),
  calendario: () => vCal({ calY,calM,calSel }), ganhos: financial.view, progresso: vProg, conquistas: vConq,
  extras: vExtras, guia: vGuia, ajustes: vSet, backup: backupView,
  foco: focusCard, 'atividades-academicas': academicDeadlines,
  revisoes: () => {
    const items = dueList();
    const future=topicsAll().map(({s,t})=>({s,t,date:nextReview(t,s)})).filter(item=>item.date&&item.date>today()).sort((a,b)=>a.date.localeCompare(b.date));
    return `<section class="card"><div class="row sb"><h2>Fila de revisão</h2>${items.length ? '<button class="pri" data-act="review-now">Revisar fila</button>' : ''}</div>${items.length ? items.map(reviewRow).join('') : '<p class="muted">Nenhuma revisão pendente agora.</p>'}</section>
    <section class="card mg-section"><h2>Revisões futuras</h2>${future.slice(0,30).map(({s,t,date})=>`<div class="item"><div class="t"><b>${esc(t.name)}</b> · ${esc(areaName(s.area))} · ${esc(s.name)}</div><time>${fmtFull(date)}</time></div>`).join('')||'<p class="muted">Nenhuma revisão futura programada.</p>'}</section>`;
  }
};

function renderMenu() {
  const { desktop, mobile } = renderNavigation(tab, dueList().length, openGroup, openChild, S.sidebarCollapsed);
  $nav.innerHTML = desktop;
  $bar.innerHTML = mobile;
  document.querySelector('.shell').classList.toggle('is-collapsed', S.sidebarCollapsed);
  const toggle = document.querySelector('[data-act="nav-collapse"]');
  const label = S.sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral';
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  toggle.setAttribute('aria-expanded', String(!S.sidebarCollapsed));
}

function hideMoney(root){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode;
    node.data=node.data.replace(/[-−]?\s*R\$[\s ]*\d[\d.]*,\d{2}/gu,' ••••');
  }
}
function render(){
  renderMenu();
  const title = allRoutes.find(([id]) => id === tab)?.[1] || 'Visão geral';
  $title.textContent = title;
  document.querySelector('#headerDate').dateTime = today();
  document.querySelector('#headerDate').textContent = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  document.querySelector('[data-act="customize"]').hidden = tab !== 'hoje';
  if(!P)document.title = title + ' · Minha Central';
  const study = studyRoutes[tab];
  const future = futurePages.get(tab);
  $app.innerHTML = (personalRoutes.includes(tab) ? personalFinance.view(tab) : workRoutes.includes(tab) ? professional.view(tab) : routes[tab]?.()) ?? (study ? vArea(...study) : future ? futureView(future, title) : navigationDirectory(tab));
  if(S.settings.privacy==='on')hideMoney($app);
  if(M){const sc=Math.floor((Date.now()-M.start)/1000);$mini.innerHTML=`<div class="mini"><span>Simulado <b data-mclock>${pad(Math.floor(sc/60))}:${pad(sc%60)}</b></span><button data-act="mock-end">Finalizar</button></div>`}
  else if(P){
    const left=Math.max(0,Math.ceil((P.remaining??(P.end-Date.now()))/1000));
    $mini.innerHTML=$app.querySelector('[data-clock]')?'':`<div class="mini"><span>${P.mode==='focus'?'Foco':'Pausa'} <b data-clock>${pad(Math.floor(left/60))}:${pad(left%60)}</b></span><button data-act="pomo-pause">${P.remaining===undefined?'Pausar':'Continuar'}</button><button data-act="pomo-stop">${P.mode==='focus'?'Encerrar':'Pular'}</button></div>`;
  }else $mini.innerHTML='';
}

/* ---------- eventos ---------- */
document.addEventListener('submit',event=>{
  if(event.target.id==='edital-search'){
    event.preventDefault();editalSearch=String(new FormData(event.target).get('query')||'');render();return;
  }
  if(event.target.id!=='error-filters')return;
  event.preventDefault();
  errorFilters[event.target.dataset.area]=Object.fromEntries(new FormData(event.target));
  render();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b||b.tagName==='SELECT'||b.tagName==='INPUT')return;
  const a=b.dataset.act,id=b.dataset.id,ar=b.dataset.a;
  const T=()=>{for(const s of S.subjects){const t=s.topics.find(x=>x.id===id);if(t)return {t,s}}return null};
  document.querySelector('#quickMenu').open = false;
  switch(a){
    case 'setup-skip':
      try{commitProfessional({settings:{...S.settings,setup:'closed'}});location.hash='hoje';render();}
      catch(error){dataError(error.message);}
      break;
    case 'nav-collapse': S.sidebarCollapsed = !S.sidebarCollapsed; persist(); renderMenu(); break;
    case 'nav-group':
      openGroup = !S.sidebarCollapsed && openGroup === id ? '' : id;
      if (S.sidebarCollapsed) { S.sidebarCollapsed = false; persist(); }
      renderMenu();
      $nav.querySelector(`[data-id="${id}"]`)?.focus();
      break;
    case 'nav-child':
      openChild = openChild === id ? '' : id;
      renderMenu();
      $nav.querySelector(`[data-id="${id}"]`)?.focus();
      break;
    case 'dash-date':
      dashboardDate = selectDate(dashboardDate, id, today());
      render();
      $app.querySelector(`[data-id="${id}"]`)?.focus();
      break;
    case 'toggle-planned':
      expandedIndicators = !expandedIndicators;
      render();
      $app.querySelector('[data-act="toggle-planned"]')?.focus();
      break;
    case 'agenda-filter':
      if(id==='all') {agendaAreas.clear();for(const area of ['uni','con','work','finance','life'])agendaAreas.add(area);}
      else if(!agendaAreas.delete(id))agendaAreas.add(id);
      render();break;
    case 'mission-skip':excludedMissions.add(id);render();break;
    case 'customize':
      openCustomizer(S.dashboard, dashboard => { S.dashboard = dashboard; persist(); render(); }, S.previousDashboard);
      break;
    case 'quick-study':
      modal(id === 'log-time' ? 'Registrar tempo' : 'Registrar questões', [
        { name: 'area', label: 'Trilha', type: 'select', options: [['uni','Universidade'],['con','Concurso']], value: 'uni' }
      ], 'Continuar', ({ area }) => (id === 'log-time' ? timeForm : questForm)(area));
      break;
    case 'review-one': reviewNow(id); break;
    case 'go':location.hash='#'+id;break;
    case 'backup-export':if(!personalState)downloadBackup();break;
    case 'backup-import':if(!personalState)document.getElementById('backup-file').click();break;
    case 'demo': demo(); break;
    case 'leave-demo': leaveDemo(); break;
    case 'reset':if(!personalState)confirmBox('Isso apaga os registros de estudo e redefine as configurações gerais. Os registros do MeuGuru são preservados.','Apagar dados acadêmicos',()=>replaceState({...emptyState(),work:S.work,finance:S.finance,personal:S.personal,life:S.life,routine:S.routine},true));break;
    case 'log-time':timeForm(ar,id);break;
    case 'log-q':questForm(ar,id);break;
    case 'review':{const x=T();if(x&&isDue(x.t,x.s)){applyReview(x.t,x.s,+b.dataset.r);persist();render()}break}
    case 'studied':{const x=T();if(x){markStudied(x.t,x.s);persist();render()}break}
    case 'open':selSubj=id;render();window.scrollTo(0,0);break;
    case 'back':selSubj=null;render();break;
    case 'add-subj':subjectForm(ar);break;
    case 'subj-edit':{const s=subj(id);subjectForm(s.area,s);break}
    case 'subj-del':{const s=subj(id);confirmBox('Excluir "'+s.name+'" com todos os conteúdos e links? Os tempos registrados continuam no histórico.','Excluir',()=>{S.subjects=S.subjects.filter(x=>x.id!==id);const lessons=S.academics.lessons.filter(item=>item.subject===id).map(item=>item.id);
      for(const key of ['assessments','attendance','lessons'])S.academics[key]=S.academics[key].filter(item=>item.subject!==id);
      S.academics.exceptions=S.academics.exceptions.filter(item=>!lessons.includes(item.lesson));
      for(const contest of S.academics.contests)contest.subjects=contest.subjects.filter(item=>item.subject!==id);
      S.tasks.forEach(k=>{if(k.subj===id)k.subj=''});selSubj=null;persist();render()});break}
    case 'topics-add':topicsForm(id);break;
    case 'topic-edit':{const x=T();if(x)topicEdit(x.s.id,id);break}
    case 'topic-del':{const x=T();if(x)confirmBox('Excluir o conteúdo "'+x.t.name+'"?','Excluir',()=>{x.s.topics=x.s.topics.filter(t=>t.id!==id);for(const t of x.s.topics)if(t.parent===id)t.parent='';for(const item of S.academics.assessments)item.topics=item.topics.filter(topic=>topic!==id);persist();render()});break}
    case 'link-add':linkForm(id);break;
    case 'link-del':{const s=subj(id);s.links=s.links.filter(l=>l.id!==b.dataset.x);persist();render();break}
    case 'task-add':taskForm(ar);break;
    case 'task-edit':taskForm(ar,S.tasks.find(k=>k.id===id));break;
    case 'task-del':{const k=S.tasks.find(x=>x.id===id);confirmBox('Excluir a atividade "'+k.title+'"?','Excluir',()=>{S.tasks=S.tasks.filter(x=>x.id!==id);persist();render()});break}
    case 'con-date':modal('Data da prova',[{name:'d',label:'Data',type:'date',required:true,value:S.settings.conDate}],'Salvar',v=>{S.settings.conDate=v.d;persist();render()});break;
    case 'con-nodate':S.settings.conDate='';persist();render();break;
    case 'cal-prev':calM--;if(calM<0){calM=11;calY--}render();break;
    case 'cal-next':calM++;if(calM>11){calM=0;calY++}render();break;
    case 'cal-today':{const d=new Date();calY=d.getFullYear();calM=d.getMonth();calSel=today();render();break}
    case 'cal-day':calSel=id;render();break;
    case 'mission-focus':{
      const s=S.subjects.find(item=>item.topics.some(topic=>topic.id===id));
      const task=S.tasks.find(item=>item.id===id);
      if(s||task)startPomo(s?.area||task.area,s?.id||task.subj,s?id:'');
      break;
    }
    case 'pomo-start':startPomo(focusSel.area,focusSel.subj,focusSel.topic);break;
    case 'pomo-pause':if(P){if(P.remaining===undefined)P.remaining=Math.max(0,P.end-Date.now());else{P.end=Date.now()+P.remaining;delete P.remaining;}render();}break;
    case 'pomo-stop':stopPomo();break;
    case 'sub':location.hash='#'+studyLinks[ar][id];break;
    case 'review-now':reviewNow();break;
    case 'cycle-new':{
      const cycle=S.academics.cycle||={adaptive:false,members:[],excluded:[],rounds:[]};
      cycle.rounds.push({start:S.cycleStart||today(),end:today(),subjects:cycleData().map(({s,target,done})=>({id:s.id,name:s.name,target,done}))});
      cycle.excluded=S.sessions.filter(item=>item.date===today()).map(item=>item.id);
      S.cycleStart=today();persist();render();break;
    }
    case 'mock-start':startMock();break;
    case 'mock-end':endMock();break;
    case 'mock-add':mockForm(null);break;
    case 'mock-edit':mockForm(S.mocks.find(m=>m.id===id));break;
    case 'mock-del':{const m=S.mocks.find(x=>x.id===id);confirmBox('Excluir o simulado "'+m.name+'"?','Excluir',()=>{S.mocks=S.mocks.filter(x=>x.id!==id);persist();render()});break}
    case 'err-add':errorForm(ar);break;
    case 'err-edit':errorForm(ar,S.errors.find(x=>x.id===id));break;
    case 'err-review-task':{
      const entry=S.errors.find(item=>item.id===id);
      if(entry?.review&&!S.tasks.some(item=>item.sourceError===id)){
        S.tasks.push({id:uid(),area:entry.area,subj:entry.subj,title:'Revisar · '+entry.what,due:entry.review,done:false,notes:entry.fix||'',sourceError:id});
        persist();render();
      }
      break;
    }
    case 'err-del':confirmBox('Excluir este erro do caderno?','Excluir',()=>{S.errors=S.errors.filter(x=>x.id!==id);persist();render()});break;
    case 'mark':{const o=S.tasks.find(k=>k.id===id)||(T()&&T().t);if(o)markForm(o);break}
    case 'task-done':{const k=S.tasks.find(x=>x.id===id);if(k){k.done=true;if(k.status)k.status='Concluída';k.doneAt=today();persist();render()}break}
    case 'cycle-focus':focusSel={area:'con',subj:id};startPomo('con',id);break;
    case 'grade-add':gradeForm(id);break;
    case 'grade-edit':gradeForm(id,subj(id).grades.find(g=>g.id===b.dataset.x));break;
    case 'grade-del':{const sj=subj(id);confirmBox('Excluir esta avaliação?','Excluir',()=>{sj.grades=sj.grades.filter(g=>g.id!==b.dataset.x);persist();render()});break}
    case 'abs-plus':{const sj=subj(id);sj.absences=(sj.absences||0)+1;persist();render();break}
    case 'abs-edit':absForm(subj(id));break;
  }
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='backup-file'){const file=el.files[0];el.value='';chooseBackup(file);return}
  if(el.dataset.act==='err-toggle'){const x=S.errors.find(k=>k.id===el.dataset.id);if(x){x.resolved=el.checked;persist();render()}return}
  if(el.dataset.act==='ed-toggle'){
    for(const s of S.subjects){const t=s.topics.find(k=>k.id===el.dataset.id);if(t){if(el.checked)markStudied(t,s);else{t.studied=null;t.rev=null}persist();render();break}}
    return;
  }
  if(el.dataset.act==='task-toggle'){const k=S.tasks.find(x=>x.id===el.dataset.id);if(k){k.done=el.checked;if(k.status)k.status=el.checked?'Concluída':'A fazer';k.doneAt=el.checked?today():null;persist();render()}return}
  if(el.hasAttribute('data-privacy')){
    try{commitProfessional({settings:{...S.settings,privacy:el.checked?'on':'off'}});render();}
    catch(error){dataError(error.message);}
    return;
  }
  if(el.hasAttribute('data-backup-reminder')){
    try{commitProfessional({backupPrefs:{...S.backupPrefs,reminder:el.value}});render();}
    catch(error){dataError(error.message);}
    return;
  }
  if(el.dataset.act==='edital-contest'){editalContest=el.value;render();return}
  if(el.dataset.act==='performance-range'){performanceRange[el.dataset.a]=Number(el.value);render();return}
  if(el.dataset.act==='focus-area'){focusSel={area:el.value,subj:''};render();return}
  if(el.dataset.act==='focus-subj'){focusSel.subj=el.value;focusSel.topic='';render();return}
  if(el.dataset.act==='focus-topic'){focusSel.topic=el.value;return}
  if(el.dataset.set){
    const k=el.dataset.set;
    if(el.type==='number'){const n=parseInt(el.value);if(!Number.isSafeInteger(n)||n<=0){el.value=S.settings[k];return}S.settings[k]=n}
    else S.settings[k]=el.value.trim()||(k==='conName'?'Concurso':'');
    persist();
  }
});
document.querySelector('.skip-link').addEventListener('click', event => { event.preventDefault(); $app.focus(); });
document.addEventListener('click', event => { if (!event.target.closest('#quickMenu')) document.querySelector('#quickMenu').open = false; });
document.querySelector('#quickMenu').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary').focus();
});
$nav.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.getAttribute('href')==='#'+tab&&selSubj){selSubj=null;render()}});
$bar.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.getAttribute('href')==='#'+tab&&selSubj){selSubj=null;render()}});
render();
setSync(loadMessage);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(registration=>{
    const reveal=()=>{
      if(!registration.waiting||!navigator.serviceWorker.controller)return;
      const action=document.querySelector('#app-update');
      action.hidden=false;
      action.onclick=()=>{
        if(document.querySelector('dialog[open], .ov')){dataError('Conclua ou feche o formulário antes de atualizar.');return;}
        navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
        registration.waiting?.postMessage('ACTIVATE_UPDATE');
      };
    };
    reveal();
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;
      worker?.addEventListener('statechange',()=>{if(worker.state==='installed')reveal();});
    });
  }).catch(error=>console.warn('Minha Central: instalação offline indisponível.',error.name));
}

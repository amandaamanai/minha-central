import { addDays, parse, today, uid } from '../../core/utils.js';
import { validDay } from '../ganhos/model.js';

export const emptyAcademics = () => ({
  active:'', semesters:[], lessons:[], exceptions:[], assessments:[], attendance:[], contests:[], commitments:[], planDates:{}
});
export const attendanceStates = ['Presente','Ausente','Parcialmente presente','Justificada','Aula cancelada','Não registrada'];
const clock = value => typeof value==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const optClock = value => value==='' || clock(value);
const text = value => typeof value==='string';
const number = value => Number.isFinite(value) && value>=0;
const positive = value => number(value) && value>0;
const between = (day,start,end) => day>=start && day<=end;
const nonempty = value => text(value) && Boolean(value.trim());
const period = time => !time?'':time<'12:00'?'manha':time<'18:00'?'tarde':'noite';
export const minutes = time => Number(time.slice(0,2))*60+Number(time.slice(3));
const record = (item,fields) => item && Object.entries(fields).every(([key,check])=>check(item[key]));
const option = values => value => values.includes(value);
const optDay = value => value===''||validDay(value);
const id = value => text(value) && /^[a-z\d_-]{1,128}$/i.test(value);

export function validateAcademics(data,subjects) {
  const check=(valid,message)=>{if(!valid)throw new Error(message);};
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const labels={semesters:'Semestre',lessons:'Horário',exceptions:'Alteração de aula',assessments:'Avaliação',
    attendance:'Frequência',contests:'Concurso',commitments:'Compromisso'};
  const fields={id:'identificador',name:'nome ou código',start:'início',end:'encerramento',course:'curso',institution:'instituição',
    notes:'observações',closed:'situação do semestre',subject:'disciplina vinculada',weekday:'dia da semana',room:'sala',
    type:'tipo',from:'início da vigência',to:'fim da vigência',lesson:'horário vinculado',date:'data',action:'ação',
    alternate:'nova data',reason:'motivo',title:'título',time:'horário',weight:'peso',max:'nota máxima',score:'nota obtida',
    topics:'conteúdos associados',status:'situação',duration:'duração',present:'duração presente',agency:'órgão',role:'cargo',
    board:'banca',education:'escolaridade',expected:'data prevista',link:'link do edital',subjects:'matérias e pesos',area:'área',
    hours:'carga horária',minimum:'média mínima',frequency:'frequência mínima',unit:'unidade de frequência',justification:'tratamento de justificativas',
    method:'critério de avaliação',finalWeight:'peso da prova final',code:'código',teacher:'professor',credits:'créditos',
    syllabus:'ementa',bibliography:'bibliografia'};
  const verifyFields=(item,schema,label)=>{
    check(object(item),label+': registro inválido.');
    for(const [key,test] of Object.entries(schema))check(test(item[key]),label+': confira '+(fields[key]||key)+'.');
  };
  const university = new Set(subjects.filter(item=>item.area==='uni').map(item=>item.id));
  const contest = new Set(subjects.filter(item=>item.area==='con').map(item=>item.id));
  const subject = value=>university.has(value);
  const schema = {
    semesters:{name:nonempty,start:validDay,end:validDay,course:text,institution:text,notes:text,closed:value=>typeof value==='boolean'},
    lessons:{subject,weekday:value=>Number.isInteger(value)&&value>=0&&value<7,start:clock,end:clock,room:text,type:text,from:validDay,to:validDay},
    exceptions:{lesson:text,date:validDay,action:option(['cancel','move']),alternate:optDay,start:optClock,end:optClock,reason:nonempty},
    assessments:{subject,title:nonempty,type:text,date:validDay,time:optClock,weight:positive,max:positive,score:value=>value===null||number(value),
      topics:value=>Array.isArray(value)&&value.every(id),notes:text,status:option(['Agendada','Realizada','Cancelada'])},
    attendance:{subject,date:validDay,status:option(attendanceStates),duration:positive,present:number,notes:text},
    contests:{name:nonempty,agency:text,role:text,board:text,education:text,status:text,expected:optDay,date:optDay,
      link:value=>value===''||text(value)&&/^https?:\/\//i.test(value)&&URL.canParse(value),notes:text,
      subjects:value=>Array.isArray(value)&&value.every(item=>item&&contest.has(item.subject)&&positive(item.weight))},
    commitments:{title:nonempty,date:validDay,time:optClock,area:option(['uni','con','life']),notes:text}
  };
  check(object(data),'O conjunto de registros acadêmicos está ausente ou inválido.');
  if(data.planDates!==undefined){
    check(object(data.planDates),'As datas do plano de estudos estão inválidas.');
    for(const [key,value] of Object.entries(data.planDates))check(id(key)&&validDay(value),'Plano de estudos: confira a data vinculada a '+key+'.');
  }
  const location=(key,item,index)=>labels[key]+' '+(item?.name||item?.title||item?.id||'#'+(index+1));
  for(const [key,rules] of Object.entries(schema)){
    const list=data[key];
    check(Array.isArray(list),'Lista acadêmica inválida: '+labels[key]+'.');
    const ids=new Set();
    list.forEach((item,index)=>{
      const label=location(key,item,index);
      verifyFields(item,{id,...rules},label);
      check(!ids.has(item.id),label+': identificador duplicado ('+item.id+').');
      ids.add(item.id);
    });
  }
  const semesters=new Set(data.semesters.map(item=>item.id));
  check(data.active===''||data.semesters.some(item=>item.id===data.active&&!item.closed),
    'Semestre ativo: selecione um semestre existente e aberto.');
  for(const item of subjects)check(!item.semesterId||semesters.has(item.semesterId),
    'Disciplina '+item.name+': semestre vinculado não encontrado ('+item.semesterId+').');
  for(const item of data.semesters)check(item.start<=item.end,
    'Semestre '+item.name+': a data de encerramento deve ser igual ou posterior à data de início.');
  for(const item of data.lessons){
    const label='Horário '+item.id;
    check(item.start<item.end,label+': o horário de término deve ser posterior ao de início.');
    check(item.from<=item.to,label+': o fim da vigência deve ser igual ou posterior ao início.');
  }
  const lessons=new Set(data.lessons.map(item=>item.id));
  const exceptions=new Set();
  for(const item of data.exceptions){
    const label='Alteração de aula em '+item.date;
    check(!item.lesson||lessons.has(item.lesson),label+': horário vinculado não encontrado.');
    check(item.action==='cancel'||Boolean(item.lesson&&item.alternate&&item.start&&item.end&&item.start<item.end),
      label+': informe aula, nova data e horários de início e fim em ordem.');
    const key=item.lesson+':'+item.date;
    check(!exceptions.has(key),label+': já existe uma alteração para esse horário e data.');
    exceptions.add(key);
  }
  for(const item of data.assessments){
    check(item.score===null||item.score<=item.max,'Avaliação '+item.title+': a nota obtida não pode superar a nota máxima.');
    const topics=new Set(subjects.find(subject=>subject.id===item.subject).topics.map(topic=>topic.id));
    check(item.topics.every(topic=>topics.has(topic)),'Avaliação '+item.title+': associe conteúdos da disciplina selecionada.');
  }
  if(data.cycle!==undefined){
    verifyFields(data.cycle,{adaptive:value=>typeof value==='boolean',members:value=>Array.isArray(value)&&value.every(id),
      excluded:value=>Array.isArray(value)&&value.every(id), priority:value=>value===undefined||value===''||id(value),
      days:value=>value===undefined||Array.isArray(value)&&value.every(day=>Number.isInteger(day)&&day>=0&&day<=6),
      minSession:value=>value===undefined||Number.isInteger(value)&&value>0,
      maxSession:value=>value===undefined||Number.isInteger(value)&&value>=data.cycle.minSession,
      rounds:value=>Array.isArray(value)&&value.every(round=>
        record(round,{start:validDay,end:validDay,subjects:items=>Array.isArray(items)&&items.every(item=>record(item,{id,name:text,target:number,done:number}))}))},'Ciclo de estudos');
  }
  for(const item of data.attendance)check(item.present<=item.duration,
    'Frequência em '+item.date+' ('+item.id+'): a duração presente não pode superar a duração da aula.');
  for(const item of subjects){
    const profile=item.academic;
    if(profile===undefined||profile===null)continue;
    verifyFields(profile,{hours:number,minimum:number,frequency:number,unit:option(['Horas','Horas-aula','Encontros']),
      justification:option(['Ausência','Abono','Presença']),method:option(['weighted','mean','sum','final']),
      finalWeight:value=>positive(value)&&value<100,code:text,teacher:text,credits:number,type:text,room:text,syllabus:text,bibliography:text,notes:text},'Disciplina '+item.name);
    check(profile.frequency<=100,'Disciplina '+item.name+': a frequência mínima não pode superar 100%.');
    check(profile.minimum<=10||profile.method==='sum','Disciplina '+item.name+': a média mínima não pode superar 10 neste critério.');
  }
  return data;
}

export function migrateAcademics(subjects) {
  const data=emptyAcademics();
  for(const item of subjects.filter(subject=>subject.area==='uni')){
    if(item.exam) data.assessments.push({id:item.id.length>123?'legacy-exam-'+data.assessments.length:'exam-'+item.id,subject:item.id,title:'Prova de '+item.name,type:'Prova',
      date:item.exam,time:'',weight:1,max:10,score:null,topics:[],notes:'',status:'Agendada'});
  }
  return data;
}

export function nextExam(academics,subject,from=today()){
  return academics.assessments.filter(item=>item.subject===subject.id&&item.date>=from&&item.status==='Agendada')
    .map(item=>item.date).sort()[0]||'';
}

export function classesBetween(state,from,to) {
  const { academics }=state;
  const subjects=new Map(state.subjects.map(item=>[item.id,item]));
  const semesters=new Map(academics.semesters.map(item=>[item.id,item]));
  return academics.lessons.flatMap(lesson=>{
    const s=subjects.get(lesson.subject), semester=semesters.get(s.semesterId);
    const start=semester&&semester.start>lesson.from?semester.start:lesson.from;
    const end=semester&&semester.end<lesson.to?semester.end:lesson.to;
    const overrides=new Map(academics.exceptions.filter(item=>!item.lesson).map(item=>[item.date,item]));
    for(const item of academics.exceptions.filter(item=>item.lesson===lesson.id))if(!overrides.has(item.date))overrides.set(item.date,item);
    const event=(date,scheduled,time,finish)=>({id:lesson.id+'-'+scheduled,lesson:lesson.id,scheduled,kind:'lesson',area:'uni',date,
      title:s.name,s,time,finish,period:period(time),detail:lesson.room||lesson.type});
    const rows=[];
    for(let date=from>start?from:start;date<=to&&date<=end;date=addDays(date,1)){
      if(parse(date).getDay()===lesson.weekday&&!overrides.has(date))rows.push(event(date,date,lesson.start,lesson.end));
    }
    for(const item of overrides.values()){
      if(item.action==='move'&&between(item.date,start,end)&&parse(item.date).getDay()===lesson.weekday&&
        between(item.alternate,from,to)&&between(item.alternate,start,end))rows.push(event(item.alternate,item.date,item.start,item.end));
    }
    return rows;
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
}

export function gradeReport(rows,profile,simulation={}){
  const items=rows.filter(item=>item.status!=='Cancelada');
  const method=profile?.method||'weighted',minimum=profile?.minimum??7;
  const normal=items.filter(item=>method!=='final'||item.type!=='Prova final');
  const final=method==='final'?items.find(item=>item.type==='Prova final'):null;
  const value=(item,score)=>method==='sum'?score:10*score/item.max;
  const weight=item=>['weighted','final'].includes(method)?item.weight:1;
  function average(list,score){
    const scored=list.filter(item=>score(item)!==null);
    const weights=scored.reduce((sum,item)=>sum+weight(item),0);
    const points=scored.reduce((sum,item)=>sum+value(item,score(item))*weight(item),0);
    return weights ? method==='sum'?points:points/weights : null;
  }
  const finalWeight=(profile?.finalWeight??50)/100;
  const combine=(normal,exam)=>normal===null||exam===null?normal:normal*(1-finalWeight)+exam*finalWeight;
  const partial=average(normal,item=>item.score);
  const finalScore=final?(final.score??simulation[final.id]??null):null;
  const estimated=combine(average(normal,item=>item.score??simulation[item.id]??null),finalScore===null?null:10*finalScore/final.max);
  const pending=normal.filter(item=>item.score===null);
  const best=combine(average(normal,item=>item.score??item.max),final?(final.score??final.max)*10/final.max:null);
  const initial=average(normal,item=>item.score??0);
  const needed=method==='sum'?Math.max(0,minimum-(partial??0)):pending.length?
    Math.max(0,(minimum-(initial??0))*normal.reduce((sum,item)=>sum+weight(item),0)/pending.reduce((sum,item)=>sum+weight(item),0)):
    final&&final.score===null&&partial!==null?Math.max(0,(minimum-partial*(1-finalWeight))/finalWeight):null;
  const definitive=items.length&&items.every(item=>item.score!==null)?combine(partial,final?final.score*10/final.max:null):null;
  const status=!items.length?'Aguardando avaliação':definitive!==null?(definitive>=minimum?'Aprovada':'Reprovada'):
    best!==null&&best<minimum?'Em risco':final&&pending.length===0&&partial!==null&&partial<minimum?'Necessita prova final':
    partial===null?'Aguardando avaliação':'Em andamento';
  return {partial,estimated,definitive,best,needed,status,impossible:best!==null&&best<minimum};
}

export function attendanceReport(rows,profile,oldAbsences=0){
  const minimum=profile?.frequency??75;
  const charged=profile?.justification||'Ausência';
  const counted=rows.filter(item=>!['Aula cancelada','Não registrada'].includes(item.status)&&!(item.status==='Justificada'&&charged==='Abono'));
  const held=counted.reduce((sum,item)=>sum+item.duration,oldAbsences);
  const present=counted.reduce((sum,item)=>sum+(item.status==='Presente'||item.status==='Justificada'&&charged==='Presença'?item.duration:
    item.status==='Parcialmente presente'?item.present:0),0);
  const total=profile?.hours||0;
  const missed=held-present;
  const limit=total*(100-minimum)/100;
  const remaining=Math.max(0,total-held);
  return {held,present,missed,limit,remaining,allowed:limit-missed,actual:held?100*present/held:null,
    projected:total?100*(present+remaining)/Math.max(total,held):null,unrecorded:rows.filter(item=>item.status==='Não registrada').length};
}

export function academicAgenda(state,from,to){
  const subjects=new Map(state.subjects.map(item=>[item.id,item]));
  return [...classesBetween(state,from,to),
    ...state.academics.assessments.filter(item=>item.status!=='Cancelada').map(item=>({id:item.id,kind:'exam',area:'uni',
      date:item.date,time:item.time,period:period(item.time),title:item.title,s:subjects.get(item.subject),done:item.status==='Realizada'})),
    ...state.academics.contests.filter(item=>item.date||item.expected).map(item=>({id:item.id,kind:'exam',area:'con',
      date:item.date||item.expected,title:'Prova · '+item.name,done:['Prova realizada','Encerrado'].includes(item.status)})),
    ...state.academics.commitments.map(item=>({...item,kind:'manual',period:period(item.time),detail:item.notes})),
    ...state.sessions.map(item=>({id:item.id,kind:'session',area:item.area,date:item.date,title:'Sessão de estudo',s:subjects.get(item.subj),detail:item.min+' min',done:true})),
    ...state.mocks.map(item=>({id:item.id,kind:'mock',area:'con',date:item.date,title:item.name,done:true}))
  ];
}

export function put(list,item,id){
  const old=list.findIndex(record=>record.id===id);
  const value={...item,id:old<0?uid():id};
  if(old<0)list.push(value);else list[old]=value;
  return value;
}

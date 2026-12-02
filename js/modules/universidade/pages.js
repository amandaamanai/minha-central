import { addDays, esc, fmtFull, hm, today } from '../../core/utils.js';
import { dialog, field, select } from '../meuguru/forms.js';
import { csvRows } from '../pessoal/report.js';
import { weekDates } from '../dashboard/data.js';
import { attendanceReport, attendanceStates, classesBetween, gradeReport, minutes, put } from './academic.js';

export const academicRoutes={
  semestres:'Semestres',horarios:'Horários de aula',provas:'Provas',notas:'Notas e médias',frequencia:'Frequência',
  'historico-academico':'Histórico acadêmico','concursos-editais':'Concursos e editais'
};
const weekdays=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
const methods=[['weighted','Média ponderada'],['mean','Média aritmética'],['sum','Soma de pontos'],['final','Média com prova final']];
const contestStates=['Estudo pré-edital','Previsto','Edital publicado','Inscrições abertas','Prova agendada','Prova realizada','Encerrado'];
const types=['Primeira avaliação','Segunda avaliação','Terceira avaliação','Prova','Prova final','Reposição','Trabalho','Seminário','Projeto','Outras'];
const labels=items=>items.map(value=>[value,value]);
const choices=(items,field='name')=>items.map(item=>[item.id,item[field]]);
const btn=(action,label,id='')=>`<button type="button" class="sm" data-ac="${action}" data-id="${esc(id)}">${label}</button>`;
const section=(title,body)=>`<section class="card mg-section"><h2>${title}</h2>${body}</section>`;
const text=(label,name,value='')=>`<label>${label}<textarea name="${name}">${esc(value)}</textarea></label>`;
const day=(label,name,value='',required=false)=>field(label,name,value,'date',required?'required':'');
const num=(label,name,value='',min=0,max='')=>field(label,name,value,'number',`min="${min}" step="any" ${max===''?'':'max="'+max+'"'} ${value===''?'':'required'}`);
const check=(name,items,selected)=>items.map(([id,label])=>`<label><input type="checkbox" name="${name}" value="${esc(id)}"${selected.includes(id)?' checked':''}> ${esc(label)}</label>`).join('');
const get=(list,id)=>list.find(item=>item.id===id);
const dateLabel=value=>value?fmtFull(value):'—';
const format=value=>value===null?'—':new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(value);
const row=(heading,detail,actions='')=>`<div class="item"><div class="t"><b>${esc(heading)}</b><div class="small muted">${detail}</div></div><div class="row">${actions}</div></div>`;
const empty='<p class="muted">Nenhum registro neste recorte.</p>';
const requireValue=(valid,message)=>{if(!valid)throw new Error(message);};
const defaults=s=>({hours:0,frequency:75,minimum:s?.avgMin??7,unit:'Horas',justification:'Ausência',method:'weighted',finalWeight:50,code:'',teacher:'',
  credits:0,type:'',room:'',syllabus:'',bibliography:'',notes:''});

export function createAcademic({state,update,render,confirm}){
  let week=today(),weekMode='grid',dayCount=7,hide=false,filter=null;
  const simulation={};
  const subjects=(area='uni')=>state().subjects.filter(item=>item.area===area);
  const focal=()=>filter??state().academics.active;
  const selected=()=>subjects().filter(item=>!focal()||item.semesterId===focal());
  const name=id=>get(state().subjects,id)?.name||'';
  const choose=(value='',source=subjects())=>select('Disciplina','subject',choices(source),value);
  const semesterSelect=()=>`<label>Semestre <select data-ac-filter><option value="">Todos e sem semestre</option>${state().academics.semesters.map(item=>`<option value="${esc(item.id)}"${focal()===item.id?' selected':''}>${esc(item.name)}</option>`).join('')}</select></label>`;
  const form=(title,list,fields,transform,id)=>dialog(title,`<div class="mg-form-grid">${fields.join('')}</div>`,data=>{
    const raw=Object.fromEntries(data);
    update(next=>put(next.academics[list],transform(raw,data,next),id));
  });
  const numeric=(obj,keys)=>Object.assign(obj,Object.fromEntries(keys.map(key=>[key,Number(obj[key])])));
  function semester(item){
    form(item?'Editar semestre':'Novo semestre','semesters',[
      field('Nome ou código','name',item?.name,'text','required'),day('Início','start',item?.start,true),
      day('Encerramento','end',item?.end,true),field('Curso','course',item?.course),field('Instituição','institution',item?.institution),text('Observações','notes',item?.notes)
    ],raw=>({...raw,name:raw.name.trim(),closed:item?.closed||false}),item?.id);
  }
  function profile(s){
    const p=s.academic||defaults(s);
    dialog('Configuração de '+s.name,`<div class="mg-form-grid">
      ${select('Semestre','semester',choices(state().academics.semesters),s.semesterId,'Sem semestre')}
      ${field('Código','code',p.code)}${field('Professor','teacher',p.teacher)}${num('Carga horária total','hours',p.hours)}
      ${num('Créditos','credits',p.credits)}${field('Tipo de disciplina','type',p.type)}${field('Sala','room',p.room)}
      ${select('Unidade de frequência','unit',labels(['Horas','Horas-aula','Encontros']),p.unit)}
      ${num('Frequência mínima (%)','frequency',p.frequency,0,100)}
      ${select('Falta justificada','justification',labels(['Ausência','Abono','Presença']),p.justification)}
      ${select('Cálculo da média','method',methods,p.method)}${num('Mínimo para aprovação','minimum',p.minimum)}
      ${num('Peso da prova final (%)','finalWeight',p.finalWeight,0.01,99.99)}
      ${text('Ementa','syllabus',p.syllabus)}${text('Bibliografia','bibliography',p.bibliography)}${text('Observações','notes',p.notes)}</div>`,data=>{
      const values=Object.fromEntries(data), sem=values.semester;
      delete values.semester;
      const apply=()=>update(next=>{
        const target=get(next.subjects,s.id);
        requireValue((s.academic?.unit||'Horas')===values.unit||(!s.absences&&!next.academics.attendance.some(item=>item.subject===s.id)),
          'A unidade de frequência deve ser mantida enquanto houver registros.');
        if(sem)target.semesterId=sem;else delete target.semesterId;
        target.academic=numeric(values,['hours','credits','frequency','minimum','finalWeight']);
      });
      if(s.semesterId&&s.semesterId!==sem)confirm('Transferir disciplina com o histórico de estudos?', 'Transferir',apply);
      else apply();
    });
  }
  function lesson(item){
    const term=get(state().academics.semesters,state().academics.active);
    requireValue(subjects().length,'Cadastre uma disciplina antes de criar horários.');
    form(item?'Editar horário':'Novo horário','lessons',[
      choose(item?.subject),select('Dia da semana','weekday',[1,2,3,4,5,6,0].map(i=>[String(i),weekdays[i]]),String(item?.weekday??1)),
      field('Início','start',item?.start,'time','required'),field('Fim','end',item?.end,'time','required'),
      field('Sala','room',item?.room),field('Tipo de aula','type',item?.type),
      day('Vigência inicial','from',item?.from||term?.start||today(),true),day('Vigência final','to',item?.to||term?.end,true)
    ],raw=>numeric(raw,['weekday']),item?.id);
  }
  function exception(id,suspended=false){
    const [lessonId,date]=id.includes('|')?id.split('|'):['',week];
    const stored=state().academics.exceptions.find(item=>item.lesson===lessonId&&item.date===date);
    form(suspended?'Suspensão, feriado ou recesso':'Alterar uma aula','exceptions',[
      day('Data original','date',date,true),field('Motivo','reason',stored?.reason,'text','required'),
      ...(suspended?[]:[select('Ação','action',[['cancel','Cancelar aula'],['move','Remarcar aula']],stored?.action),
        day('Nova data','alternate',stored?.alternate),field('Novo início','start',stored?.start,'time'),field('Novo fim','end',stored?.end,'time')])
    ],raw=>({...raw,lesson:lessonId,action:raw.action||'cancel',alternate:raw.alternate||'',start:raw.start||'',end:raw.end||''}),stored?.id);
  }
  function assessment(item,subj){
    const options=subjects();
    requireValue(options.length,'Cadastre uma disciplina antes de criar provas.');
    const panel=form(item?'Editar avaliação':'Nova avaliação','assessments',[
      choose(item?.subject||subj),field('Título','title',item?.title,'text','required'),select('Tipo','type',labels(types),item?.type||'Prova'),
      day('Data','date',item?.date||today(),true),field('Horário','time',item?.time,'time'),num('Peso','weight',item?.weight??1,0.01),
      num('Nota máxima','max',item?.max??10,0.01),field('Nota obtida','score',item?.score??'','number','min="0" step="any"'),
      select('Status','status',labels(['Agendada','Realizada','Cancelada']),item?.status),`<fieldset data-ac-topics><legend>Conteúdos associados</legend><div></div></fieldset>`,
      text('Observações','notes',item?.notes)
    ],(raw,data)=>({...numeric(raw,['weight','max']),score:raw.score===''?null:Number(raw.score),topics:data.getAll('topic')}),item?.id);
    const subject=panel.querySelector('[name=subject]');
    const list=panel.querySelector('[data-ac-topics] div');
    const fill=()=>{list.innerHTML=check('topic',choices(get(options,subject.value).topics),item?.subject===subject.value?item.topics:[])||empty;};
    subject.addEventListener('change',fill);fill();
  }
  function presence(item,subj,date){
    requireValue(subjects().length,'Cadastre uma disciplina antes de registrar frequência.');
    form(item?'Editar frequência':'Registrar frequência','attendance',[
      choose(item?.subject||subj),day('Dia da aula','date',item?.date||date||today(),true),
      select('Situação','status',labels(attendanceStates),item?.status||'Presente'),num('Duração na unidade da disciplina','duration',item?.duration??1,0.01),
      num('Duração presente (presença parcial)','present',item?.present??0),text('Observações','notes',item?.notes)
    ],raw=>numeric(raw,['duration','present']),item?.id);
  }
  function contestForm(item){
    const properties=[['name','Nome'],['agency','Órgão'],['role','Cargo'],['board','Banca'],['education','Escolaridade']];
    const participants=subjects('con');
    form(item?'Editar concurso':'Novo concurso','contests',[
      ...properties.map(([key,label])=>field(label,key,item?.[key],'text',key==='name'?'required':'')),
      select('Situação','status',labels(contestStates),item?.status),day('Data prevista','expected',item?.expected),day('Data confirmada','date',item?.date),
      field('Link do edital','link',item?.link,'url'),text('Observações','notes',item?.notes),
      ...participants.map(s=>num('Peso de '+esc(s.name)+' (vazio para desvincular)','weight-'+s.id,item?.subjects.find(x=>x.subject===s.id)?.weight??'',0.01))
    ],raw=>({...Object.fromEntries(Object.entries(raw).filter(([key])=>!key.startsWith('weight-'))),
      subjects:participants.filter(s=>raw['weight-'+s.id]).map(s=>({subject:s.id,weight:Number(raw['weight-'+s.id])}))}),item?.id);
  }
  function simulationForm(s){
    const list=state().academics.assessments.filter(item=>item.subject===s.id&&item.score===null&&item.status!=='Cancelada');
    dialog('Simular notas de '+s.name,`<div class="mg-form-grid">${list.map(item=>field(esc(item.title),item.id,simulation[item.id]??'','number',`min="0" max="${item.max}" step="any"`)).join('')||empty}</div>`,data=>{
      for(const item of list){if(data.get(item.id)==='')delete simulation[item.id];else simulation[item.id]=Number(data.get(item.id));}
      render();
    },'Simular');
  }
  function assessmentRows(s){
    return state().academics.assessments.filter(item=>item.subject===s.id).sort((a,b)=>a.date.localeCompare(b.date))
      .map(item=>row(item.title,[dateLabel(item.date),item.time,esc(item.type),esc(item.status),item.score===null?'Sem nota':format(item.score)+' / '+format(item.max)]
        .filter(Boolean).join(' · '),btn('assessment-edit','Editar',item.id))).join('');
  }
  function grades(s){
    const list=state().academics.assessments.filter(item=>item.subject===s.id);
    const result=gradeReport(list,s.academic||defaults(s),simulation);
    return section(esc(s.name),`<p><b>${result.status}</b>${result.impossible?' · Aprovação matematicamente impossível neste conjunto de avaliações':''}</p>
      <p>Parcial ${format(result.partial)} · Simulação ${format(result.estimated)} · Definitiva ${format(result.definitive)}
      · Nota média ou pontos ainda necessários ${format(result.needed)}</p><div class="row">${btn('profile','Critérios',s.id)}${btn('assessment-new','Nova avaliação',s.id)}${btn('simulate','Simular notas',s.id)}</div>
      ${assessmentRows(s)||empty}`);
  }
  function frequency(s){
    const list=state().academics.attendance.filter(item=>item.subject===s.id);
    const p=s.academic||defaults(s);
    const data=attendanceReport(list,p);
    const percent=value=>value===null?'—':format(value)+'%';
    const facts=[['Frequência atual',percent(data.actual)],['Mínimo exigido',percent(p.frequency)],['Projeção',percent(data.projected)],
      ['Faltas',format(data.missed)],['Faltas permitidas',p.hours?format(data.allowed):'—'],['Carga realizada',format(data.held)],
      ['Carga restante',p.hours?format(data.remaining):'—'],['Aulas sem registro',data.unrecorded]];
    return section(esc(s.name),`<div class="tiles">${facts.map(([label,value])=>`<div class="tile"><b>${value}</b><p class="small">${label}</p></div>`).join('')}</div>
      <progress aria-label="Frequência atual" max="100" value="${data.actual??0}"></progress>
      <p class="small">Unidade: ${esc(p.unit)} · Realizada ${format(data.held)} · Presenças ${format(data.present)} · Faltas ${format(data.missed)}
      · Aulas sem registro ${data.unrecorded}</p><p>Atual ${percent(data.actual)} · Projeção com presença integral ${percent(data.projected)}
      · Limite de faltas ${p.hours?format(data.limit):'—'} · Faltas permitidas ${p.hours?format(data.allowed):'—'} · Carga restante ${p.hours?format(data.remaining):'—'}</p>
      ${s.absences?'<p class="muted">Faltas legadas sem unidade: '+s.absences+' em <a href="#extras">Registros anteriores</a>.</p>':''}
      ${p.hours&&data.allowed<=0?'<p class="pf-warning">Verifique o limite de faltas.</p>':''}
      <div class="row">${btn('profile','Configurar frequência',s.id)}${btn('attendance-new','Registrar aula',s.id)}</div>
      ${list.map(item=>row(dateLabel(item.date),esc(item.status)+' · '+format(item.duration)+' · '+esc(item.notes),btn('attendance-edit','Editar',item.id))).join('')||empty}`);
  }
  function timetable(){
    const dates=weekDates(week).slice(0,dayCount), ids=new Set(selected().map(item=>item.id));
    const events=classesBetween(state(),dates[0],dates.at(-1)).filter(item=>ids.has(item.s.id));
    const visible=hide?dates.filter(date=>events.some(item=>item.date===date)):dates;
    const first=events.length?Math.floor(Math.min(...events.map(item=>minutes(item.time)))/60)*60:480;
    const last=events.length?Math.ceil(Math.max(...events.map(item=>minutes(item.finish)))/60)*60:540;
    const hours=Array.from({length:(last-first)/60},(_,index)=>first+index*60);
    const bad=event=>events.some(item=>item.id!==event.id&&item.date===event.date&&item.time<event.finish&&event.time<item.finish);
    const lanes=date=>{
      const ends=[];
      const rows=events.filter(item=>item.date===date).map(item=>{
        let index=ends.findIndex(end=>end<=item.time);
        if(index<0)index=ends.length;
        ends[index]=item.finish;
        return {item,index};
      });
      return rows.map(row=>({...row,laneCount:ends.length}));
    };
    const clock=value=>String(Math.floor(value/60)).padStart(2,'0')+':00';
    const timeline=`<div class="ac-timeline" style="--days:${Math.max(1,visible.length)};--hours:${hours.length}">
      <div></div>${visible.map(date=>`<h3 class="${date===today()?'ac-current':''}">${weekdays[new Date(date+'T12:00').getDay()]} ${date.slice(8)}</h3>`).join('')}
      <div class="ac-clock">${hours.map(hour=>`<span>${clock(hour)}</span>`).join('')}</div>
      ${visible.map(date=>`<div class="ac-lane">${lanes(date).map(({item,index,laneCount})=>`<div class="ac-slot" style="--lane:${index};--lane-count:${laneCount};--subject:${esc(item.s.color)};--offset:${(minutes(item.time)-first)/60};--span:${(minutes(item.finish)-minutes(item.time))/60}">
        <b>${esc(item.title)}</b><p class="small">${item.time}–${item.finish} · ${esc(item.detail)}</p>
        ${bad(item)?'<p class="pf-warning">Conflito de horário</p>':''}${btn('exception','Alterar esta aula',item.lesson+'|'+item.scheduled)}
      </div>`).join('')}</div>`).join('')}</div>`;
    const blocks=dates.map((date,index)=>{
      const items=events.filter(item=>item.date===date);
      if(hide&&!items.length)return '';
      let maxEnd='';
      const cards=items.map((item,i)=>{
        const overlap=items.some((other,j)=>i!==j&&item.time<other.finish&&other.time<item.finish);
        const gap=maxEnd&&maxEnd<item.time?'Intervalo livre de '+hm(minutes(item.time)-minutes(maxEnd)):'';
        if(item.finish>maxEnd)maxEnd=item.finish;
        return `<div class="ac-lesson" style="--subject:${esc(item.s.color)}"><b>${esc(item.title)}</b><p>${item.time}–${item.finish} · ${esc(item.detail)}</p>
          ${overlap?'<p class="pf-warning">Conflito de horário</p>':''}${gap?`<p class="muted">${gap}</p>`:''}
          ${btn('exception','Alterar esta aula',item.lesson+'|'+item.scheduled)}${btn('attendance-new','Frequência',item.s.id+'|'+date)}</div>`;
      }).join('');
      return `<section class="card"><h3>${weekdays[(index+1)%7]}</h3><p>${dateLabel(date)} · ${hm(items.reduce((sum,item)=>sum+minutes(item.finish)-minutes(item.time),0))}</p>${cards||empty}</section>`;
    }).join('');
    return section('Grade semanal',`<div class="row">${semesterSelect()}${btn('week-prev','Anterior')}${btn('week-today','Hoje')}${btn('week-next','Próxima')}
      ${btn('week-mode',weekMode==='grid'?'Ver lista':'Ver grade')}${[5,6,7].map(count=>btn('week-count',count===5?'Seg–sex':count===6?'Seg–sáb':'Semana completa',count)).join('')}${btn('week-hide',hide?'Mostrar dias vazios':'Ocultar dias vazios')}
      ${btn('lesson-new','Novo horário')}${btn('suspension','Registrar suspensão')}</div><p>Total da semana ${hm(events.reduce((sum,item)=>sum+minutes(item.finish)-minutes(item.time),0))}</p>
      ${weekMode==='grid'?timeline:''}<div class="ac-week ${weekMode==='grid'?'ac-list-fallback':''}">${blocks}</div>
      <details><summary>Horários cadastrados</summary>${state().academics.lessons.map(item=>row(name(item.subject),weekdays[item.weekday]+' · '+item.start+'–'+item.end,btn('lesson-edit','Editar',item.id))).join('')||empty}</details>
      <details><summary>Alterações e suspensões</summary>${state().academics.exceptions.map(item=>row(dateLabel(item.date),esc(item.reason),btn('exception-remove','Restaurar aula',item.id))).join('')||empty}</details>`);
  }
  function view(route){
    const a=state().academics;
    if(route==='horarios')return timetable();
    if(route==='provas')return section('Avaliações',`${semesterSelect()}${btn('assessment-new','Nova avaliação')}`)+selected().map(s=>section(esc(s.name),assessmentRows(s)||empty)).join('');
    if(route==='notas'||route==='frequencia')return section(academicRoutes[route],semesterSelect())+(selected().map(route==='notas'?grades:frequency).join('')||section('Disciplinas',empty));
    if(route==='concursos-editais')return section('Concursos e editais',`<p>Preparação contínua disponível em <a href="#concurso">Concurso</a>.</p>${btn('contest-new','Novo concurso')}
      ${a.contests.map(item=>row(item.name,[esc(item.status),esc(item.board),dateLabel(item.date||item.expected),item.subjects.map(x=>esc(name(x.subject))+' × '+x.weight).join(', ')].join(' · '),btn('contest-edit','Editar',item.id))).join('')||empty}`);
    if(route==='historico-academico')return section('Histórico acadêmico',`<p>Registro pessoal de estudos.</p><div class="row">${semesterSelect()}${btn('history-export','Exportar CSV')}<a href="#universidade">Cadastrar disciplina</a></div>
      ${selected().map(s=>{
        const profile=s.academic||defaults(s);
        const grade=gradeReport(a.assessments.filter(item=>item.subject===s.id),profile);
        const frequency=attendanceReport(a.attendance.filter(item=>item.subject===s.id),profile);
        return row(s.name,[esc(get(a.semesters,s.semesterId)?.name||'Sem semestre'),format(profile.hours)+' '+esc(profile.unit),
          'Nota final '+format(grade.definitive),'Frequência '+(frequency.actual===null?'—':format(frequency.actual)+'%'),grade.status].join(' · '));
      }).join('')||empty}`);
    return section(academicRoutes[route],`${btn('semester-new','Novo semestre')}
      ${a.semesters.map(item=>row(item.name,`${dateLabel(item.start)} a ${dateLabel(item.end)} · ${item.closed?'Encerrado':item.id===a.active?'Ativo':item.start>today()?'Futuro':'Disponível'}
        · ${esc(item.course)} · ${esc(item.institution)}`,btn('semester-edit','Editar',item.id)+btn('semester-select','Consultar',item.id)
        +(item.closed?'':btn('semester-active','Ativar',item.id))+btn('semester-toggle',item.closed?'Reabrir':'Encerrar',item.id))).join('')||empty}`)+
      section('Disciplinas do período',semesterSelect()+selected().map(item=>row(item.name,
        esc(get(a.semesters,item.semesterId)?.name||'Sem semestre')+' · '+hm(state().sessions.filter(x=>x.subj===item.id).reduce((sum,x)=>sum+x.min,0)),
        btn('profile','Configurar disciplina',item.id))).join(''));
  }
  function cycleForm(){
    const cycle=state().academics.cycle||{adaptive:false,members:[],excluded:[],rounds:[]};
    dialog('Configurar ciclo',`<div class="mg-form-grid">${num('Minutos por ciclo','duration',state().settings.cycleMin,1)}
      ${select('Modalidade','adaptive',[['no','Proporcional'],['yes','Adaptativa']],cycle.adaptive?'yes':'no')}
      ${num('Sessão mínima (min)','minSession',cycle.minSession??15,1)}${num('Sessão máxima (min)','maxSession',cycle.maxSession??60,1)}
      ${select('Prioridade manual','priority',choices(subjects('con')),cycle.priority,'Sem prioridade')}
      <fieldset><legend>Dias disponíveis (vazio inclui todos)</legend>${check('available',weekdays.map((name,index)=>[String(index),name]),(cycle.days||[]).map(String))}</fieldset>
      <fieldset><legend>Matérias participantes (vazio inclui todas)</legend>${check('member',choices(subjects('con')),cycle.members)}</fieldset>
      <p>Meta diária ajustável nas configurações. Rodadas registradas: ${cycle.rounds.length}.</p></div>`,data=>update(next=>{
      const minSession=Number(data.get('minSession')),maxSession=Number(data.get('maxSession'));
      requireValue(Number.isInteger(minSession)&&Number.isInteger(maxSession)&&maxSession>=minSession,'Confira a duração mínima e máxima da sessão.');
      next.settings.cycleMin=Number(data.get('duration'));
      next.academics.cycle={...cycle,minSession,maxSession,priority:data.get('priority'),days:data.getAll('available').map(Number),
        adaptive:data.get('adaptive')==='yes',members:data.getAll('member')};
    }));
  }
  function exportHistory(){
    const lines=selected().map(s=>{
      const profile=s.academic||defaults(s);
      const report=gradeReport(state().academics.assessments.filter(item=>item.subject===s.id),profile);
      const attendance=attendanceReport(state().academics.attendance.filter(item=>item.subject===s.id),profile);
      return [get(state().academics.semesters,s.semesterId)?.name||'',s.name,profile.hours,profile.unit,report.definitive??'',attendance.actual??'',report.status];
    });
    const content=csvRows(['Semestre','Disciplina','Carga','Unidade','Nota final','Frequência registrada (%)','Situação'],lines);
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='historico-academico.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function onClick(action,id){
    const a=state().academics,s=get(state().subjects,id);
    const handlers={
      'semester-new':()=>semester(),'semester-edit':()=>semester(get(a.semesters,id)),
      'semester-select':()=>{filter=id;render();},'semester-active':()=>{filter=id;update(next=>{next.academics.active=id;});},
      'semester-toggle':()=>{const item=get(a.semesters,id);confirm(item.closed?'Reabrir este semestre?':'Encerrar este semestre e preservar o histórico?',item.closed?'Reabrir':'Encerrar',
        ()=>update(next=>{get(next.academics.semesters,id).closed=!item.closed;if(next.academics.active===id)next.academics.active='';}));},
      profile:()=>profile(s),'lesson-new':()=>lesson(),'lesson-edit':()=>lesson(get(a.lessons,id)),
      'week-prev':()=>{week=addDays(week,-7);render();},'week-next':()=>{week=addDays(week,7);render();},
      'week-today':()=>{week=today();render();},'week-count':id=>{dayCount=Number(id);render();},'week-hide':()=>{hide=!hide;render();},'week-mode':()=>{weekMode=weekMode==='grid'?'list':'grid';render();},
      exception:()=>exception(id),suspension:()=>exception('',true),
      'exception-remove':()=>update(next=>{next.academics.exceptions=next.academics.exceptions.filter(item=>item.id!==id);}),
      'assessment-new':()=>assessment(null,id),'assessment-edit':()=>assessment(get(a.assessments,id)),
      'attendance-new':()=>presence(null,...id.split('|')),'attendance-edit':()=>presence(get(a.attendance,id)),
      simulate:()=>simulationForm(s),'contest-new':()=>contestForm(),'contest-edit':()=>contestForm(get(a.contests,id)),
      reschedule:()=>dialog('Reagendar conteúdo',day('Novo dia','date',a.planDates?.[id]||today(),true),data=>{
        const date=data.get('date');
        requireValue(date>=today(),'Escolha hoje ou uma data futura.');
        update(next=>{(next.academics.planDates||={})[id]=date;});
      }),
      'cycle-config':cycleForm,'history-export':exportHistory,
      commitment:()=>form('Novo compromisso','commitments',[field('Título','title','','text','required'),day('Data','date',id||today(),true),
        field('Horário','time','','time'),select('Área','area',[['uni','Universidade'],['con','Concurso'],['life','Vida pessoal']]),text('Observações','notes')],raw=>raw)
    };
    handlers[action]?.();
  }
  document.addEventListener('click',event=>{
    const element=event.target.closest('[data-ac]');
    if(!element)return;
    try{onClick(element.dataset.ac,element.dataset.id);}catch(error){dialog('Confira os dados',`<p>${esc(error.message)}</p>`,()=>{},'Ok');}
  });
  document.addEventListener('change',event=>{if(event.target.hasAttribute('data-ac-filter')){filter=event.target.value;render();}});
  const subjectPanel=s=>s.area==='uni'?section('Registro acadêmico',`<div class="row">${btn('profile','Configuração da disciplina',s.id)}
    ${btn('assessment-new','Nova avaliação',s.id)}${btn('attendance-new','Registrar frequência',s.id)}</div>${assessmentRows(s)||empty}`):'';
  return {view, subjectPanel, selected, semesterSelect};
}

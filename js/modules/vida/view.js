import {addDays,esc,fmtFull,hm,parse,safeUrl,today} from '../../core/utils.js';
import {weekDates} from '../dashboard/data.js';
import {field,select,dialog,notify} from '../meuguru/forms.js';
import {put} from '../universidade/academic.js';
import {frequencies,metrics,habitOn,habitStats} from './model.js';
export const lifeRoutes={vida:'Rotina pessoal',treinos:'Treinos',habitos:'Hábitos','historico-treinos':'Histórico de treinos'};
const labels=values=>values.map(value=>[value,value]);
const days=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const text=(label,name,value='')=>`<label>${label}<textarea name="${name}">${esc(value)}</textarea></label>`;
const num=(label,key,value)=>field(label,key,value??'','number','min="0" step="any"');
const date=(label,key,value,required=false)=>field(label,key,value,'date',required?'required':'');
const btn=(action,title,id='')=>`<button type="button" class="sm" data-life="${action}" data-id="${esc(id)}">${title}</button>`;
const section=(title,body)=>`<section class="card mg-section"><h2>${title}</h2>${body}</section>`;
const row=(name,information,actions)=>`<div class="item"><div class="t"><b>${esc(name)}</b><p class="small muted">${information}</p></div><div class="row">${actions}</div></div>`;
const weekdays=(chosen=[])=>`<fieldset><legend>Dias da semana</legend><div class="row">${days.map((name,index)=>`<label><input name="days" type="checkbox" value="${index}"${chosen.includes(index)?' checked':''}> ${name}</label>`).join('')}</div></fieldset>`;
const empty='<p class="muted">Nenhum registro neste recorte.</p>';
const required='required';
function numbers(item,keys){for(const key of keys)item[key]=Number(item[key]);return item;}
export function createLife({state,update,render}){
  let week=today(),execution=null;
  const data=()=>state().life;
  const get=(key,id)=>data()[key].find(item=>item.id===id);
  const submit=(title,fields,save)=>dialog(title,`<div class="mg-form-grid">${fields.join('')}</div>`,form=>save(Object.fromEntries(form),form));
  const save=(key,item,id)=>update(next=>put(next[key],item,id));
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  function exercise(id){
    const item=get('exercises',id);
    submit(item?'Editar exercício':'Novo exercício',[
      field('Nome','name',item?.name,'text',required),field('Categoria','category',item?.category),field('Grupo muscular','muscle',item?.muscle),
      field('Equipamento','equipment',item?.equipment),text('Descrição','description',item?.description),num('Séries','sets',item?.sets),
      num('Repetições','reps',item?.reps),num('Carga (kg, se aplicável)','load',item?.load),num('Duração (segundos)','duration',item?.duration),
      num('Descanso (segundos)','rest',item?.rest),field('Link','link',item?.link),text('Observações','notes',item?.notes)
    ],raw=>save('exercises',{...numbers(raw,['sets','reps','load','duration','rest']),link:safeUrl(raw.link)},id));
  }
  function plan(id,duplicate=false){
    const item=get('plans',id);
    const exercises=data().exercises;
    submit(duplicate?'Duplicar plano':item?'Editar plano':'Novo plano',[
      field('Nome','name',item?.name,'text',required),field('Objetivo','goal',item?.goal),weekdays(item?.days),
      field('Horário preferido','start',item?.start,'time'),num('Duração estimada (minutos)','duration',item?.duration),
      select('Tipo','mode',labels(['Treino','Descanso','Descanso ativo']),item?.mode),text('Observações','notes',item?.notes),
      ...exercises.map(exercise=>{
        const i=item?.items.findIndex(row=>row.exercise===exercise.id)??-1,v=i<0?exercise:item.items[i];
        return `<fieldset><legend>${esc(exercise.name)}</legend>${num('Ordem (vazio para omitir)','order-'+exercise.id,i<0?'':i+1)}
          ${num('Séries','sets-'+exercise.id,v.sets)}${num('Repetições','reps-'+exercise.id,v.reps)}${num('Descanso em segundos','rest-'+exercise.id,v.rest)}</fieldset>`;
      })
    ],(raw,form)=>{
      const items=exercises.filter(x=>Number(raw['order-'+x.id])>0).sort((a,b)=>Number(raw['order-'+a.id])-Number(raw['order-'+b.id]))
        .map(x=>({exercise:x.id,sets:Number(raw['sets-'+x.id]),reps:Number(raw['reps-'+x.id]),rest:Number(raw['rest-'+x.id])}));
      assert(raw.mode!=='Treino'||items.length,'Inclua ao menos um exercício no treino.');
      save('plans',{name:raw.name,goal:raw.goal,days:form.getAll('days').map(Number),start:raw.start,duration:Number(raw.duration),
        mode:raw.mode,items,notes:raw.notes},duplicate?undefined:id);
    });
  }
  function workout(id,planned,items=[],elapsed){
    const item=get('workouts',id);
    submit(item?'Editar treino realizado':'Registrar treino realizado',[
      select('Plano','plan',data().plans.map(item=>[item.id,item.name]),item?.plan||planned?.id,'Sem plano'),
      field('Nome','name',item?.name||planned?.name,'text',required),date('Dia','date',item?.date||today(),true),
      num('Tempo realizado (minutos)','duration',item?.duration??elapsed),text('Observações','notes',item?.notes),
      ...(item?.items||items).map((exercise,index)=>num('Carga de '+esc(exercise.name),'load-'+index,exercise.load))
    ],raw=>{
      save('workouts',{plan:raw.plan,name:raw.name,date:raw.date,duration:Number(raw.duration),notes:raw.notes,
        items:(item?.items||items).map((exercise,index)=>({...exercise,load:Number(raw['load-'+index])}))},id);
      if(planned){execution=null;render();}
    });
  }
  function habit(id){
    const item=get('habits',id);
    submit(item?'Editar hábito':'Novo hábito',[
      field('Nome','name',item?.name,'text',required),field('Categoria','category',item?.category),field('Ícone ou emoji','icon',item?.icon),
      field('Cor','color',item?.color||'#934661','color'),select('Frequência','frequency',Object.entries(frequencies),item?.frequency),weekdays(item?.days),
      select('Tipo de meta','metric',Object.entries(metrics),item?.metric),num('Meta','target',item?.target??1),field('Unidade','unit',item?.unit),
      date('Início','start',item?.start||today(),true),date('Fim','until',item?.until),date('Pausar até','pause',item?.pause),
      field('Horário preferido','preferred',item?.preferred,'time'),field('Lembrete interno','reminder',item?.reminder),
      `<label><input type="checkbox" name="agenda"${item?.agenda?' checked':''}> Exibir na agenda</label>`
    ],(raw,form)=>{
      const days=form.getAll('days').map(Number);
      assert(raw.frequency!=='days'||days.length,'Selecione ao menos um dia da semana.');
      save('habits',{...raw,agenda:form.has('agenda'),days,target:raw.metric==='boolean'?1:Number(raw.target)},id);
    });
  }
  function log(id,date,value){
    assert(date<=today(),'Escolha hoje ou uma data anterior.');
    const item=get('habits',id);
    assert(item&&habitOn(item,date),'Não há hábito programado nesse dia.');
    const old=data().logs.find(item=>item.habit===id&&item.date===date);
    save('logs',{habit:id,date,value:Number(value)},old?.id);
  }
  function logForm(id,date){
    const item=get('habits',id);
    const old=data().logs.find(item=>item.habit===id&&item.date===date);
    submit('Registrar '+item.name,[num('Quantidade realizada','value',old?.value??item.target)],raw=>log(id,date,raw.value));
  }
  function habits(){
    const dates=weekDates(week),from=dates[0],end=dates.at(-1);
    return section('Acompanhamento de hábitos',`<div class="row">${btn('habit-new','Novo hábito')}${btn('week-prev','Semana anterior')}${btn('week-today','Hoje')}${btn('week-next','Próxima semana')}</div>
      <p>${fmtFull(from)} a ${fmtFull(end)}</p><div class="overflow"><table><thead><tr><th>Hábito</th>${dates.map(date=>`<th scope="col">${days[parse(date).getDay()]} ${date.slice(8)}</th>`).join('')}<th>Progresso</th></tr></thead>
      <tbody>${data().habits.map(item=>{
        const stats=habitStats(data(),item,from,end);
        const month=habitStats(data(),item,week.slice(0,7)+'-01',week>today()?week:today());
        return `<tr><th scope="row">${esc(item.icon)} ${esc(item.name)} ${btn('habit-edit','Editar',item.id)}</th>${dates.map(date=>{
          const value=data().logs.find(log=>log.habit===item.id&&log.date===date)?.value;
          if(!habitOn(item,date))return '<td title="Sem programação">—</td>';
          if(date>today())return '<td title="Programado">•</td>';
          return item.metric==='boolean'?`<td><input type="checkbox" data-life-check="${esc(item.id)}" data-day="${date}" aria-label="${esc(item.name)} em ${fmtFull(date)}"${value?' checked':''}>${value===0?'<small> Não concluído</small>':''}</td>`:
            `<td>${btn('habit-log',value===undefined?'Registrar':esc(value)+' / '+esc(item.target),item.id+'|'+date)}</td>`;
        }).join('')}<td>${stats.done}/${stats.scheduled} semana · ${month.done}/${month.scheduled} mês · sequência ${month.current}</td></tr>`;
      }).join('')}</tbody></table></div>${data().habits.length?'':empty}`);
  }
  const elapsed=()=>Math.max(0,Math.floor(((execution.paused||Date.now())-execution.since)/1000));
  function execute(){
    const current=execution.plan.items[execution.index],next=execution.plan.items[execution.index+1];
    const subject=current?get('exercises',current.exercise):null;
    return section('Treino em andamento',`<p>${esc(execution.plan.name)} · ${execution.index}/${execution.plan.items.length} exercícios registrados</p>
      <progress aria-label="Progresso do treino" max="${Math.max(1,execution.plan.items.length)}" value="${execution.index}"></progress>
      <p data-life-elapsed>${elapsed()} s</p>${subject?`<h3>${esc(subject.name)}</h3><p>${current.sets} séries · ${current.reps} repetições · ${subject.duration} s · descanso ${current.rest} s</p>`:''}
      ${next?`<p>Próximo: ${esc(get('exercises',next.exercise).name)}</p>`:''}
      <ul>${execution.rows.map(row=>`<li>${esc(row.name)} · ${row.state}</li>`).join('')}</ul><div class="row">
      ${btn('workout-pause',execution.paused?'Continuar':'Pausar')}
      ${current&&!execution.paused?btn('exercise-done','Concluir exercício')+btn('exercise-skip','Pular exercício'):''}${btn('workout-finish','Encerrar treino')}</div>`);
  }
  function workouts(){
    return (execution?execute():'')+section('Planos de treino',`<div class="row">${btn('plan-new','Novo plano')}${btn('workout-manual','Registrar treino manualmente')}<a href="#historico-treinos">Ver histórico</a></div>
      ${data().plans.map(item=>row(item.name,`${esc(item.mode)} · ${item.days.map(day=>days[day]).join(', ')} · ${item.duration} min · ${item.items.length} exercícios`,
        btn('plan-edit','Editar',item.id)+btn('plan-copy','Duplicar',item.id)+(item.mode==='Descanso'?'':btn('workout-start','Iniciar',item.id)))).join('')||empty}`)+
      section('Exercícios',btn('exercise-new','Novo exercício')+data().exercises.map(item=>row(item.name,esc([item.category,item.muscle,item.equipment].filter(Boolean).join(' · ')),
        btn('exercise-edit','Editar',item.id))).join(''));
  }
  function history(){
    const t=today(),nowMonth=t.slice(0,7),start=weekDates(t)[0];
    const records=data().workouts.slice().sort((a,b)=>b.date.localeCompare(a.date));
    return section('Histórico de treinos',`<p>${records.filter(item=>item.date>=start&&item.date<=t).length} na semana · ${records.filter(item=>item.date.startsWith(nowMonth)).length} no mês
      · ${hm(records.reduce((sum,item)=>sum+item.duration,0))} registrados</p>
      ${records.map(item=>row(item.name,fmtFull(item.date)+' · '+hm(item.duration)+' · '+esc(item.items.map(x=>x.name+' '+x.load+' kg ('+x.state+')').join(', ')),
        btn('workout-edit','Corrigir',item.id))).join('')||empty}`);
  }
  function overview(){
    const now=today(),planned=data().plans.filter(item=>item.days.includes(parse(now).getDay()));
    const scheduled=data().habits.filter(item=>habitOn(item,now));
    const done=scheduled.filter(item=>(data().logs.find(row=>row.habit===item.id&&row.date===now)?.value||0)>=item.target).length;
    const sessions=data().workouts.filter(item=>item.date>=weekDates(now)[0]&&item.date<=now);
    return section('Rotina pessoal',`<div class="tiles"><div class="tile theme-training"><b>Treino de hoje</b><p>${esc(planned.map(item=>item.name).join(', ')||'Sem treino planejado')}</p></div>
      <div class="tile theme-training"><b>Hábitos de hoje</b><p>${done} concluídos · ${scheduled.length-done} pendentes</p></div>
      <div class="tile theme-training"><b>Semana</b><p>${sessions.length} treinos · ${hm(sessions.reduce((sum,item)=>sum+item.duration,0))}</p></div></div>
      <div class="row"><a href="#treinos">Treinos</a><a href="#habitos">Hábitos</a><a href="#historico-treinos">Histórico</a></div>`);
  }
  const actions={
    'habit-new':()=>habit(),'habit-edit':habit,'habit-log':id=>logForm(...id.split('|')),
    'exercise-new':()=>exercise(),'exercise-edit':exercise,'plan-new':()=>plan(),'plan-edit':plan,'plan-copy':id=>plan(id,true),
    'workout-start':id=>{assert(!execution,'Já existe um treino em andamento.');execution={plan:get('plans',id),index:0,rows:[],since:Date.now(),paused:0};render();},
    'workout-pause':()=>{if(execution.paused){execution.since+=Date.now()-execution.paused;execution.paused=0;}else execution.paused=Date.now();render();},
    'exercise-done':()=>advance('Concluído'),'exercise-skip':()=>advance('Pulado'),
    'workout-finish':()=>workout(undefined,execution.plan,execution.rows,Math.round(elapsed()/60)),
    'workout-manual':()=>workout(),'workout-edit':workout,
    'week-prev':()=>{week=addDays(week,-7);render();},'week-today':()=>{week=today();render();},'week-next':()=>{week=addDays(week,7);render();}
  };
  function advance(state){
    const exercise=get('exercises',execution.plan.items[execution.index++].exercise);
    execution.rows.push({name:exercise.name,state,load:exercise.load});render();
  }
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-life]');
    if(el)try{actions[el.dataset.life]?.(el.dataset.id);}catch(error){notify(error.message);}
  });
  document.addEventListener('change',event=>{
    const id=event.target.dataset.lifeCheck;
    if(id)try{log(id,event.target.dataset.day,Number(event.target.checked));}catch(error){notify(error.message);}
  });
  setInterval(()=>{const panel=document.querySelector('[data-life-elapsed]');if(panel&&execution)panel.textContent=elapsed()+' s';},1000);
  return {view:route=>({vida:overview,treinos:workouts,habitos:habits,'historico-treinos':history}[route]()),reset:()=>{week=today();execution=null;}};
}

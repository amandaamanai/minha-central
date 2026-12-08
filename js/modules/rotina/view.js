import {addDays,esc,fmtFull,hm,parse,today,ymd} from '../../core/utils.js';
import {weekDates} from '../dashboard/data.js';
import {dialog,field,select,notify} from '../meuguru/forms.js';
import {put} from '../universidade/academic.js';
import {areas,kinds,repeats,statuses,conflicts,minute,planRoutine,subtract,time} from './model.js';

export const routineRoutes={agenda:'Agenda e planejamento','minha-rotina':'Disponibilidade semanal'};
const weekNames=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const opts=Object.entries;
const label=value=>[value,value];
const btn=(key,name,id='',extra='')=>`<button type="button" class="sm" data-rt="${key}" data-id="${esc(id)}" ${extra}>${name}</button>`;
const section=(name,body)=>`<section class="card mg-section"><h2>${name}</h2>${body}</section>`;
const day=(name,key,value)=>field(name,key,value,'date','required');
const note=(name,key,value='')=>`<label>${name}<textarea name="${key}">${esc(value)}</textarea></label>`;
const checks=(name,key,set)=>`<fieldset><legend>${name}</legend><div class="row">${weekNames.map((item,index)=>`<label><input type="checkbox" name="${key}" value="${index}"${set.includes(index)?' checked':''}> ${item}</label>`).join('')}</div></fieldset>`;
const accuracy=(start,end)=>Math.max(0,minute(end)-minute(start));
export function createRoutine({state,update,render,events,candidates,focus}){
  let date=today(),mode='week',draft=[],waiting=[],generated=false,drag='';
  const routine=()=>state().routine;
  const byId=(list,id)=>routine()[list].find(item=>item.id===id);
  const problem=message=>{throw new Error(message);};
  const group=fields=>`<div class="mg-form-grid">${fields.join('')}</div>`;
  const flow=(title,fields,save,name)=>dialog(title,group(fields),data=>save(Object.fromEntries(data),data),name);
  function eventForm(id,original=''){
    const series=byId('events',id);
    const change=routine().overrides.find(item=>item.series===id&&item.original===original);
    const item=change&&!change.cancelled?change:series;
    flow(series?'Editar compromisso':'Novo compromisso',[
      field('Título','title',item?.title,'text','required'),select('Categoria','area',opts(areas).filter(([id])=>id!=='work'),item?.area),
      day('Data','date',change?.date||original||series?.date||date),
      field('Início','start',item?.start,'time'),field('Fim','end',item?.end,'time'),
      field('Local','location',item?.location),field('Lembrete interno','reminder',item?.reminder),field('Cor','color',item?.color||'#387085','color'),
      select('Prioridade','priority',['Normal','Alta','Baixa'].map(label),item?.priority),select('Status','status',statuses.map(label),item?.status),
      select('Recorrência','repeat',opts(repeats),series?.repeat||'none'),field('Repetir até','until',series?.until,'date'),
      checks('Dias da semana (recorrência personalizada)','days',series?.days||[]),note('Descrição','notes',item?.notes),
      ...(original?[select('Aplicar a','scope',[['one','Somente esta ocorrência'],['series','Toda a série']])]:[])
    ],(raw,data)=>{
      const scope=raw.scope;delete raw.scope;
      const value={...raw,days:data.getAll('days').map(Number)};
      if(value.repeat==='custom'&&!value.days.length)problem('Selecione os dias da recorrência.');
      update(next=>{
        if(scope==='one')put(next.overrides,{...value,repeat:'none',until:'',series:id,original},change?.id);
        else put(next.events,value,id);
      });
    });
  }
  function confirmDelete(id,original){
    flow('Excluir compromisso',[select('Aplicar a','scope',[['one','Somente esta ocorrência'],['series','Toda a série']])],raw=>update(next=>{
      if(raw.scope==='series'){next.events=next.events.filter(item=>item.id!==id);next.overrides=next.overrides.filter(item=>item.series!==id);}
      else put(next.overrides,{series:id,original,cancelled:true},next.overrides.find(item=>item.series===id&&item.original===original)?.id);
    }),'Excluir');
  }
  function windowForm(id){
    const item=byId('windows',id);
    flow(item?'Editar intervalo':'Novo intervalo',[
      select('Dia','day',weekNames.map((name,index)=>[String(index),name]),String(item?.day??1)),
      select('Disponibilidade','area',[['all','Qualquer área'],...opts(areas).filter(([id])=>id!=='work'),['rest','Descanso, deslocamento ou refeição']],item?.area),
      field('Início','start',item?.start,'time','required'),field('Fim','end',item?.end,'time','required'),field('Rótulo','label',item?.label)
    ],raw=>update(next=>put(next.windows,{...raw,day:Number(raw.day)},id)));
  }
  function saveBlock(raw,id,proposed){
    const item=proposed||byId('blocks',id);
    const value={...item,...raw,locked:raw.locked==='true'};
    if(value.start>=value.end)problem('O fim deve ser posterior ao início.');
    if(value.due&&(value.date>value.due&&value.due>=today()||value.date===value.due&&value.deadline&&value.end>value.deadline))problem('O bloco ultrapassa o prazo.');
    const existing=events(value.date,value.date).filter(event=>event.kind!=='planned'||event.id!==(item?.replaces||id));
    if(existing.some(event=>event.time&&event.finish&&value.start<event.finish&&event.time<value.end))problem('Esse horário conflita com outro compromisso.');
    if(proposed){draft=draft.map(row=>row.id===id?{...value,id}:row);render();}
    else update(next=>put(next.blocks,value,id));
  }
  function blockForm(id,isDraft,when=''){
    const item=isDraft?draft.find(row=>row.id===id):byId('blocks',id);
    flow(item?'Editar bloco':'Novo bloco planejado',[
      field('Título','title',item?.title,'text','required'),select('Área','area',opts(areas).filter(([id])=>['uni','con'].includes(id)),item?.area),
      day('Data','date',when||item?.date||date),field('Início','start',item?.start,'time','required'),field('Fim','end',item?.end,'time','required'),
      select('Status','status',statuses.map(label),item?.status),select('Bloquear horário','locked',[['false','Não'],['true','Sim']],String(item?.locked||false)),
      note('Observações','notes',item?.notes)
    ],raw=>saveBlock({source:'',subject:'',topic:'',due:'',deadline:'',...item,...raw},id,isDraft?item:null));
  }
  function plan(){
    flow('Gerar planejamento',[
      select('Período','preset',[['today','Hoje'],['tomorrow','Amanhã'],['week','Próximos 7 dias'],['custom','Personalizado']]),
      select('Tipo de plano','action',[['new','Adicionar novos blocos'],['move','Reorganizar pendências de hoje']]),
      day('De (personalizado)','start',date),day('Até (personalizado)','end',addDays(date,6))
    ],raw=>{
      const start=raw.preset==='custom'?raw.start:raw.preset==='tomorrow'?addDays(today(),1):today();
      const end=raw.preset==='custom'?raw.end:raw.preset==='week'?addDays(today(),6):start;
      const relocating=raw.action==='move';
      const rows=events(start,end);
      const pending=relocating?rows.filter(item=>item.kind==='planned'&&item.date===today()&&!item.locked&&!item.done):[];
      const origins=new Map(pending.map(item=>[item.source||item.id,item]));
      const plannedSources=new Set(origins.keys());
      const items=[...pending.map(item=>({id:item.source||item.id,title:item.title,area:item.area,due:item.due,deadline:item.deadline,
        duration:accuracy(item.time,item.finish),subject:item.subject,topic:item.topic,reason:item.notes||'Bloco pendente'})),
        ...candidates(start,end).filter(item=>!plannedSources.has(item.id))];
      const result=planRoutine(routine(),items,rows.filter(item=>!pending.includes(item)),start,end,{goals:{uni:state().settings.uniGoal,con:state().settings.conGoal}});
      for(const item of result.suggestions)if(origins.has(item.source))item.replaces=origins.get(item.source).id;
      generated=true;draft=result.suggestions;waiting=result.waiting;render();
    },'Gerar sugestões');
  }
  function accept(ids){
    const selected=draft.filter(item=>ids.includes(item.id));
    const existing=events(selected.map(item=>item.date).sort()[0]||date,selected.map(item=>item.date).sort().at(-1)||date);
    const replacedIds=new Set(selected.map(item=>item.replaces).filter(Boolean));
    const bad=conflicts([...existing.filter(item=>item.kind!=='planned'||!replacedIds.has(item.id)),...selected.map(item=>({...item,time:item.start,finish:item.end}))]);
    if(selected.some(item=>bad.has(item.id)))problem('Há sugestões em conflito. Ajuste os horários antes de aceitar.');
    update(next=>{
      for(const {replaces,...item} of selected){
        const old=next.blocks.find(row=>row.id===replaces);
        if(replaces){
          if(!old||old.locked||old.status!=='Pendente')problem('O bloco original foi alterado. Gere novamente o plano.');
          put(next.blocks,{...item,source:old.source},old.id);
        }else if(!next.blocks.some(row=>row.source&&row.source===item.source&&row.status!=='Cancelado'))put(next.blocks,item);
      }
    });
    draft=draft.filter(item=>!ids.includes(item.id));render();
  }
  function eventCard(item,bad){
    const controls=item.kind==='manual'&&item.series?btn('event-edit','Editar',item.series+'|'+item.original)+btn('event-delete','Excluir',item.series+'|'+item.original):
      item.kind==='planned'?btn('block-edit','Editar',item.id)+(item.done?'':btn('study','Iniciar',item.id))+btn('block-delete','Cancelar',item.id):'';
    return `<article tabindex="-1" id="rt-${esc(item.id)}" class="routine-event" data-kind="${item.kind}"${item.color?` style="--event-color:${esc(item.color)}"`:''}
      ${item.kind==='planned'&&!item.locked&&!item.done?` draggable="true" data-movable="${esc(item.id)}"`:''}>
      <b>${esc(item.title)}</b><p class="small">${item.time?esc(item.time)+(item.finish?'–'+esc(item.finish)+' · '+hm(accuracy(item.time,item.finish)):''):'Sem horário'}
      · ${esc(kinds[item.kind]||item.kind)}${item.done?' · Concluído':''}</p>
      ${item.detail?`<p class="small muted">${esc(item.detail)}</p>`:''}${bad.has(item.id)?'<p class="pf-warning">Conflito de horário</p>':''}<div class="row">${controls}</div></article>`;
  }
  const rangeOf=()=>{
    if(mode==='day')return [date];
    if(mode==='week')return weekDates(date);
    const first=date.slice(0,7)+'-01';
    const next=parse(first);next.setMonth(next.getMonth()+1);
    const days=[];
    for(let d=first;parse(d)<next;d=addDays(d,1))days.push(d);
    return days;
  };
  const listing=(list,bad)=>list.slice().sort((a,b)=>(a.time||'24:00').localeCompare(b.time||'24:00')).map(item=>eventCard(item,bad)).join('');
  function timedWeek(days,items){
    const timed=items.filter(item=>item.time);
    if(!timed.length)return '';
    const start=Math.floor(Math.min(...timed.map(item=>minute(item.time)))/60)*60;
    const end=Math.min(1440,Math.ceil(Math.max(...timed.map(item=>item.finish?minute(item.finish):minute(item.time)+30))/60)*60);
    const hourCount=(end-start)/60;
    const dates=days.map(date=>{
      const records=timed.filter(item=>item.date===date).sort((a,b)=>a.time.localeCompare(b.time));
      const occupied=[];
      const positioned=records.map(item=>{
        const begin=minute(item.time);
        const finish=item.finish?minute(item.finish):Math.min(end,begin+30);
        let column=occupied.findIndex(value=>value<=begin);
        if(column<0)column=occupied.length;
        occupied[column]=finish;
        return {item,begin,finish,column};
      });
      return `<div class="rt-lane">${positioned.map(({item,begin,finish,column})=>`<button type="button" class="rt-slot" data-rt="event-jump" data-id="${esc(item.id)}"
        style="--offset:${(begin-start)/60};--span:${(finish-begin)/60};--column:${column};--columns:${occupied.length}"
        data-kind="${item.kind}">${esc(item.time)} ${esc(item.title)}</button>`).join('')}</div>`;
    });
    return `<div class="rt-timeline" style="--hours:${hourCount}"><span></span>
      ${days.map(date=>`<b${date===today()?' class="ac-current"':''}>${weekNames[parse(date).getDay()]} ${date.slice(8)}</b>`).join('')}
      <div class="rt-hours">${Array.from({length:hourCount},(_,index)=>`<span>${time(start+index*60)}</span>`).join('')}</div>${dates.join('')}</div>`;
  }
  function agenda(){
    const days=rangeOf(),all=events(days[0],days.at(-1));
    const filtered=all.filter(item=>routine().filters.includes(item.kind)),bad=conflicts(all);
    const active=filtered.filter(item=>item.date===date);
    const visible=mode==='month'?`<div class="routine-month">${'<span></span>'.repeat((parse(days[0]).getDay()+6)%7)}${days.map(d=>btn('select-day',parse(d).getDate()+' · '+filtered.filter(item=>item.date===d).length,d,`aria-pressed="${d===date}" aria-label="${fmtFull(d)}"`)).join('')}</div>`:
      mode==='week'?`${timedWeek(days,filtered)}<div class="routine-week">${days.map(d=>{
        const eventsOnDay=filtered.filter(item=>item.date===d);
        const open=subtract(routine().windows.filter(item=>item.day===parse(d).getDay()&&item.area!=='rest').map(item=>({start:minute(item.start),end:minute(item.end)})),
          [...all.filter(item=>item.date===d&&item.time&&item.finish),...routine().windows.filter(item=>item.day===parse(d).getDay()&&item.area==='rest').map(item=>({time:item.start,finish:item.end}))]
            .map(item=>({start:minute(item.time),end:minute(item.finish)})));
        return `<section data-drop-day="${d}"><h3>${weekNames[parse(d).getDay()]} · ${d.slice(8)}</h3>${listing(eventsOnDay,bad)||'<p class="small muted">Sem eventos</p>'}
        ${open.length?`<p class="small muted">Disponível: ${open.map(slot=>time(slot.start)+'–'+time(slot.end)).join(', ')}</p>`:''}</section>`;
      }).join('')}</div>`:'';
    return section('Agenda e planejamento',`<div class="row">${btn('previous','Anterior')}${btn('today','Hoje')}${btn('next','Próximo')}
      ${[['day','Dia'],['week','Semana'],['month','Mês']].map(([id,name])=>btn('mode',name,id,`aria-pressed="${id===mode}"`)).join('')}
      ${btn('event-new','Novo compromisso')}${btn('block-new','Novo bloco')}${btn('plan','Gerar ou reorganizar plano')}<a href="#minha-rotina">Disponibilidade semanal</a></div>
      <p>${fmtFull(days[0])}${days.length>1?' a '+fmtFull(days.at(-1)):''}</p>
      <details><summary>Filtros da agenda</summary><div class="row">${opts(kinds).filter(([id])=>!['work','correction','finance','workout','habit'].includes(id)).map(([id,label])=>`<label><input type="checkbox" data-rt-filter="${id}"${routine().filters.includes(id)?' checked':''}> ${label}</label>`).join('')}</div></details>
      ${visible}
      ${mode==='week'?'':`<h3>${fmtFull(date)}${date===today()?' · hoje':''}</h3><h4>Com horário</h4>${listing(active.filter(item=>item.time),bad)||'<p class="muted">Nenhum.</p>'}<h4>Sem horário definido</h4>${listing(active.filter(item=>!item.time),bad)||'<p class="muted">Nenhum.</p>'}`}`)+
      (generated?section('Sugestões de planejamento',`<p>Escolha os blocos que deseja inserir na agenda.</p>${draft.length?btn('accept-all','Aceitar todos'):'<p class="muted">Sem sugestões disponíveis.</p>'}
        ${draft.map(item=>`<div class="item"><div class="t"><b>${esc(item.title)}</b><p>${fmtFull(item.date)} · ${item.start}–${item.end} · ${esc(item.notes)}</p></div>
          <div class="row">${btn('accept','Aceitar',item.id)}${btn('draft-edit','Editar',item.id)}${btn('draft-remove','Remover',item.id)}</div></div>`).join('')}
        ${waiting.length?`<details open><summary>Sem horário disponível (${waiting.length})</summary><ul>${waiting.map(item=>`<li>${esc(item.title)} · ${hm(item.duration)}</li>`).join('')}</ul></details>`:''}`):'');
  }
  function availability(){
    return section('Disponibilidade semanal',`<div class="row">${btn('window-new','Adicionar intervalo')}${btn('settings','Preferências de planejamento')}</div>
      <p class="muted">Cadastre períodos de estudo e pausas. A agenda mantém ${routine().margin} min livres entre sugestões.</p>
      ${routine().windows.filter(item=>item.area!=='work').sort((a,b)=>(a.day+6)%7-(b.day+6)%7||a.start.localeCompare(b.start)).map(item=>`<div class="item"><div class="t"><b>${weekNames[item.day]} · ${item.start}–${item.end}</b>
        <p>${esc(item.label||areas[item.area]||(item.area==='rest'?'Descanso ou deslocamento':'Qualquer área'))}</p></div>
        <div class="row">${btn('window-edit','Editar',item.id)}${btn('window-delete','Excluir',item.id)}</div></div>`).join('')||'<p>Nenhum horário cadastrado.</p>'}`);
  }
  function navigate(offset){
    if(mode==='month'){const value=parse(date.slice(0,7)+'-01');value.setMonth(value.getMonth()+offset);date=ymd(value);}
    else date=addDays(date,offset*(mode==='week'?7:1));
    render();
  }
  const actions={
    previous:()=>navigate(-1),next:()=>navigate(1),today:()=>{date=today();render();},mode:id=>{mode=id;render();},
    'event-jump':id=>document.getElementById('rt-'+id)?.focus(),
    'select-day':id=>{date=id;render();},'event-new':()=>eventForm(),'event-edit':id=>eventForm(...id.split('|')),'event-delete':id=>confirmDelete(...id.split('|')),
    'block-new':id=>blockForm(undefined,false,id&&/^\d{4}-\d{2}-\d{2}$/.test(id)?id:''),'block-edit':id=>blockForm(id,false),'draft-edit':id=>blockForm(id,true),
    'block-delete':id=>flow('Cancelar bloco',['<p>O registro ficará no histórico.</p>'],()=>update(next=>{next.blocks.find(item=>item.id===id).status='Cancelado';}),'Cancelar bloco'),
    'draft-remove':id=>{draft=draft.filter(item=>item.id!==id);render();},
    'window-new':()=>windowForm(),'window-edit':windowForm,'window-delete':id=>update(next=>{next.windows=next.windows.filter(item=>item.id!==id);}),
    plan,accept:id=>accept([id]),'accept-all':()=>accept(draft.map(item=>item.id)),
    study:id=>{const block=byId('blocks',id);if(['uni','con'].includes(block.area))focus(block);else notify('Edite o status após realizar o bloco.');},
    settings:()=>flow('Preferências',[
      field('Margem livre após cada bloco (min)','margin',routine().margin,'number','min="0" max="120" required'),
      ...routine().order.filter(area=>area!=='work').map((area,index)=>select('Prioridade '+(index+1),'area'+index,opts(areas).filter(([id])=>id!=='work'),area))
    ],raw=>update(next=>{next.margin=Number(raw.margin);next.order=[raw.area0,raw.area1,raw.area2,'work'];}))
  };
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-rt]');
    if(!el)return;
    try{actions[el.dataset.rt]?.(el.dataset.id);}catch(error){notify(error.message);}
  });
  document.addEventListener('change',event=>{
    const key=event.target.dataset.rtFilter;
    if(key)try{update(next=>{next.filters=event.target.checked?[...new Set([...next.filters,key])]:next.filters.filter(id=>id!==key);});}catch(error){notify(error.message);}
  });
  document.addEventListener('dragstart',event=>{drag=event.target.closest('[data-movable]')?.dataset.movable||'';if(drag)event.dataTransfer.setData('text/plain',drag);});
  document.addEventListener('dragover',event=>{if(drag&&event.target.closest('[data-drop-day]'))event.preventDefault();});
  document.addEventListener('drop',event=>{
    const moved=event.target.closest('[data-drop-day]')?.dataset.dropDay;
    if(moved&&drag){event.preventDefault();blockForm(drag,false,moved);}
    drag='';
  });
  document.addEventListener('dragend',()=>{drag='';});
  return {view:route=>route==='minha-rotina'?availability():agenda(),reset:()=>{date=today();mode='week';draft=[];waiting=[];generated=false;}};
}

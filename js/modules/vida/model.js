import {addDays,diff,parse} from '../../core/utils.js';
import {validDay} from '../ganhos/model.js';
import {minute,time,periodFor} from '../rotina/model.js';

export const emptyLife=()=>({exercises:[],plans:[],workouts:[],habits:[],logs:[]});
const text=value=>typeof value==='string';
const numeric=value=>Number.isFinite(value)&&value>=0;
const nonempty=value=>text(value)&&Boolean(value.trim());
const id=value=>text(value)&&/^[a-z0-9_-]{1,128}$/i.test(value);
const days=value=>Array.isArray(value)&&value.every(item=>Number.isInteger(item)&&item>=0&&item<7);
const clock=value=>value===''||text(value)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const optDate=value=>value===''||validDay(value);
export const frequencies={daily:'Diário',days:'Dias específicos',weekly:'Semanal',monthly:'Mensal'};
export const metrics={boolean:'Conclusão',quantity:'Quantidade',duration:'Duração',count:'Ocorrências'};
const shape=(item,schema)=>item&&Object.entries(schema).every(([key,check])=>check(item[key]));
export function validateLife(data){
  const require=valid=>{if(!valid)throw new Error('Confira os dados de treinos e hábitos.');};
  require(data&&typeof data==='object');
  const list=(key,fields)=>{
    const items=data[key];
    require(Array.isArray(items)&&items.every(item=>shape(item,{id,...fields}))&&new Set(items.map(item=>item.id)).size===items.length);
    return new Set(items.map(item=>item.id));
  };
  const exercises=list('exercises',{name:nonempty,category:text,muscle:text,equipment:text,description:text,sets:numeric,reps:numeric,load:numeric,duration:numeric,
    rest:numeric,link:value=>value===''||text(value)&&/^https?:\/\//i.test(value)&&URL.canParse(value),notes:text});
  const plans=list('plans',{name:nonempty,goal:text,days,start:clock,duration:value=>numeric(value)&&value>0,mode:value=>['Treino','Descanso','Descanso ativo'].includes(value),
    items:value=>Array.isArray(value)&&value.every(item=>shape(item,{exercise:id,sets:numeric,reps:numeric,rest:numeric})&&exercises.has(item.exercise)),notes:text});
  list('workouts',{plan:value=>value===''||plans.has(value),name:nonempty,date:validDay,duration:numeric,notes:text,
    items:value=>Array.isArray(value)&&value.every(item=>shape(item,{name:nonempty,state:value=>['Concluído','Pulado'].includes(value),load:numeric}))});
  const habits=list('habits',{name:nonempty,category:text,icon:text,color:value=>text(value)&&/^#[0-9a-f]{6}$/i.test(value),
    frequency:value=>Object.hasOwn(frequencies,value),metric:value=>Object.hasOwn(metrics,value),target:value=>numeric(value)&&value>0,unit:text,days,start:validDay,
    until:optDate,pause:optDate,preferred:clock,reminder:text,agenda:value=>typeof value==='boolean'});
  list('logs',{habit:value=>habits.has(value),date:validDay,value:numeric});
  require(new Set(data.logs.map(item=>item.habit+':'+item.date)).size===data.logs.length);
  require(data.habits.every(item=>!item.until||item.until>=item.start));
  return data;
}
export function habitOn(habit,date){
  if(date<habit.start||habit.until&&date>habit.until||habit.pause&&date<=habit.pause)return false;
  if(habit.frequency==='daily')return true;
  if(habit.frequency==='days')return habit.days.includes(parse(date).getDay());
  if(habit.frequency==='weekly')return diff(date,habit.start)%7===0;
  return date.slice(8)===habit.start.slice(8);
}
export function habitStats(data,habit,from,to){
  const logs=new Map(data.logs.filter(item=>item.habit===habit.id).map(item=>[item.date,item.value]));
  let scheduled=0,done=0,current=0,best=0;
  for(let date=from;date<=to;date=addDays(date,1)){
    if(!habitOn(habit,date))continue;
    scheduled++;
    if((logs.get(date)||0)>=habit.target){done++;current++;best=Math.max(best,current);}else current=0;
  }
  return {scheduled,done,current,best};
}
export function lifeEvents(data,from,to){
  const rows=[];
  const completed=new Set(data.workouts.map(item=>item.plan+':'+item.date));
  const habits=new Map(data.logs.map(item=>[item.habit+':'+item.date,item.value]));
  for(let date=from;date<=to;date=addDays(date,1)){
    for(const plan of data.plans.filter(item=>item.days.includes(parse(date).getDay())&&item.mode!=='Descanso')){
      const end=plan.start&&minute(plan.start)+Math.round(plan.duration);
      rows.push({id:'workout-'+plan.id+'-'+date,kind:'workout',area:'life',date,title:plan.name,time:plan.start,
        finish:end&&end<1440?time(end):'',period:periodFor(plan.start),done:completed.has(plan.id+':'+date),detail:plan.duration+' min'});
    }
    for(const habit of data.habits.filter(item=>item.agenda&&habitOn(item,date))){
      rows.push({id:'habit-'+habit.id+'-'+date,kind:'habit',area:'life',date,title:habit.name,time:habit.preferred,
        period:periodFor(habit.preferred),color:habit.color,done:(habits.get(habit.id+':'+date)||0)>=habit.target,detail:habit.reminder});
    }
  }
  return rows;
}

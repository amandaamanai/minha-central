import { addDays, diff } from '../../core/utils.js';

export function studyDays(exam, date) {
  return exam && exam > date ? Math.max(1, diff(exam, date) - 2) : 0;
}

export function distributeTopics(subjects, date, options) {
  if(options)return distributeWithinCapacity(subjects,date,options);
  const schedule = {};
  for (const subject of subjects) {
    if (subject.area !== 'uni') continue;
    const days = studyDays(subject.exam, date);
    if (!days) continue;
    const pending = subject.topics.filter(topic => !topic.studied);
    pending.forEach((topic, index) => {
      const day = addDays(date, Math.floor(index * days / pending.length));
      (schedule[day] ||= []).push({ t: topic, s: subject });
    });
  }
  return schedule;
}


function distributeWithinCapacity(subjects,date,{limit,lessons,manual={}}){
  const schedule={};
  const load=new Map();
  for(const item of lessons){
    const minute=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
    load.set(item.date,(load.get(item.date)||0)+minute(item.finish)-minute(item.time));
  }
  let overload=0;
  const pending=subjects.flatMap(s=>s.exam>date?s.topics.filter(t=>!t.studied).map(t=>({s,t})):[])
    .sort((a,b)=>a.s.exam.localeCompare(b.s.exam)||(b.t.weight||3)-(a.t.weight||3));
  for(const item of pending){
    const cost=item.t.estimate||25;
    let placed=false;
    const chosen=manual[item.t.id];
    const days=chosen&&chosen>=date&&chosen<item.s.exam?[chosen]:
      Array.from({length:studyDays(item.s.exam,date)},(_,index)=>addDays(date,index));
    for(const day of days){
      const reserved=(load.get(day)||0);
      if(reserved+cost>limit)continue;
      (schedule[day]||=[]).push(item);
      load.set(day,reserved+cost);
      placed=true;break;
    }
    if(!placed)overload++;
  }
  Object.defineProperty(schedule,'overload',{value:overload});
  return schedule;
}

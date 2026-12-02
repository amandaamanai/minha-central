export function allocateCycle(weights, minutes) {
  if (weights.length === 0) return [];
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight, index) => {
    const exact = minutes * weight / totalWeight;
    const whole = Math.floor(exact);
    return { index, whole, remainder: exact - whole };
  });
  const result = shares.map(share => share.whole);
  const remaining = minutes - result.reduce((sum, value) => sum + value, 0);
  shares.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of shares.slice(0, remaining)) result[index]++;
  return result;
}

export function cycleWeights(subjects,questions,reviews,adaptive){
  return subjects.map(subject=>{
    const base=subject.weight||3;
    if(!adaptive)return base;
    const rows=questions.filter(item=>item.subj===subject.id);
    const total=rows.reduce((sum,item)=>sum+item.total,0);
    const correct=rows.reduce((sum,item)=>sum+item.correct,0);
    const accuracyFactor=total>=20?(total-correct)/total:0;
    const overdue=reviews.filter(item=>item.s.id===subject.id).length;
    const pending=subject.topics.filter(item=>!item.studied).length;
    return base*(1+accuracyFactor+Math.min(3,overdue)*0.15+Math.min(4,pending)*0.1);
  });
}

export function splitSessions(total,min,max){
  if(!Number.isInteger(total)||!Number.isInteger(min)||!Number.isInteger(max)||min<1||max<min||total<0)return null;
  if(total===0)return [];
  const count=Math.ceil(total/max);
  if(count*min>total)return null;
  const base=Math.floor(total/count),extra=total%count;
  return Array.from({length:count},(_,index)=>base+(index<extra?1:0));
}

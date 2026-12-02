export function leaves(topics){
  const parents=new Set(topics.map(topic=>topic.parent).filter(Boolean));
  return topics.filter(topic=>!parents.has(topic.id));
}
export function topicTree(topics){
  return topics.filter(item=>!item.parent).map(item=>({item,children:topics.filter(child=>child.parent===item.id)}));
}
export function topicProgress(topics,weight){
  const rows=leaves(topics),done=rows.filter(item=>item.studied);
  const totalWeight=rows.reduce((sum,item)=>sum+weight(item),0);
  const completedWeight=done.reduce((sum,item)=>sum+weight(item),0);
  return {simple:rows.length?Math.round(done.length/rows.length*100):0,weighted:totalWeight?Math.round(completedWeight/totalWeight*100):0};
}
export function parseTopics(input,makeId){
  const result=[];
  let parent='';
  for(const line of input.split(/\r?\n/)){
    const name=line.trim().replace(/^[\-•*]\s+|^\d+[.)]\s+/,'').trim();
    if(!name)continue;
    const child=/^\s/.test(line)&&parent;
    const item={id:makeId(),name,parent:child||'',url:'',studied:null,rev:null,revs:[]};
    result.push(item);
    if(!child)parent=item.id;
  }
  return result;
}

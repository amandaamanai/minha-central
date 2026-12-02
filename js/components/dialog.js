import { esc } from '../core/utils.js';

function modal(title,fields,label,onSubmit,opt){
  opt=opt||{};
  const ov=document.createElement('div');ov.className='ov';
  const fh=fields.map(f=>{
    const id='f_'+f.name,v=f.value==null?'':f.value;let c;
    if(f.type==='select')c=`<select id="${id}">${f.options.map(o=>`<option value="${esc(o[0])}"${String(o[0])===String(v)?' selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
    else if(f.type==='textarea')c=`<textarea id="${id}" placeholder="${esc(f.ph||'')}">${esc(v)}</textarea>`;
    else c=`<input id="${id}" type="${f.type||'text'}" value="${esc(v)}" placeholder="${esc(f.ph||'')}"${f.min!=null?` min="${f.min}"`:''}${f.type==='number'?' step="any"':''}>`;
    return `<div><label for="${id}">${esc(f.label)}</label>${c}${f.hint?`<div class="hint">${esc(f.hint)}</div>`:''}</div>`;
  }).join('');
  ov.innerHTML=`<form class="md" novalidate><h2>${esc(title)}</h2>${opt.text?`<p class="muted">${esc(opt.text)}</p>`:''}${fields.length?`<div class="fields">${fh}</div>`:''}<div class="row sb"><button type="button" data-x="1">Cancelar</button><button class="${opt.danger?'danger':'pri'}" type="submit">${esc(label)}</button></div></form>`;
  const close=()=>{ov.remove();document.removeEventListener('keydown',esk)};
  const esk=e=>{if(e.key==='Escape')close()};
  document.addEventListener('keydown',esk);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.querySelector('[data-x]').onclick=close;
  ov.querySelector('form').onsubmit=e=>{
    e.preventDefault();const vals={};let invalid;
    fields.forEach(f=>{const el=ov.querySelector('#f_'+f.name);vals[f.name]=el.value.trim();el.classList.remove('err');if((f.required&&!vals[f.name])||!el.validity.valid){el.classList.add('err');invalid ||= el}});
    if(invalid){invalid.focus();return}onSubmit(vals);close();
  };
  document.body.appendChild(ov);
  const first=ov.querySelector('input,select,textarea');(first||ov.querySelector('button.pri,button.danger')).focus();
  return ov;
}
const confirmBox=(msg,label,cb)=>modal('Confirmar',[],label,cb,{text:msg,danger:true});

export { modal, confirmBox };

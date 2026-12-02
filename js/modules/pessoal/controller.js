import { esc,today,addDays } from '../../core/utils.js';
import { money,toCents } from '../meuguru/model.js';
import { stamp,monthLabel } from '../meuguru/dates.js';
import { dialog,field,notify,select,periodFields,readPeriod } from '../meuguru/forms.js';
import { dayField } from '../ganhos/view.js';
import { confirmedReceiptEntries,nextMonth,sum,validDay } from '../ganhos/model.js';
import { personalView,invoiceDetails,routes,kinds,button } from './view.js';
import { amountCSV,csvRows,overview,outlays,searchEntries } from './report.js';
import { adjust,advancePurchase,balance,boxBalance,budgetAt,cancelPurchase,debtPosition,endMonth,frequencies,invoices,linkReceipt,materialize,methods,
  moveReserve,occurrences,payDebt,payInvoice,refundPurchase,requireValue,reserve,saveAccount,saveBox,saveBudget,saveCard,saveDebt,saveEntry,savePurchase,saveRule,settled,transfer } from './model.js';

const val=(form,key)=>String(form.get(key)||'').trim();
const decimal=cents=>cents===undefined?'':(cents/100).toFixed(2).replace('.',',');
const cash=(label,name,cents,required=true)=>field(label+' (R$)',name,decimal(cents),'text','inputmode="decimal"'+(required?' required':''));
const note=(label='Observações',name='notes',value='')=>`<label>${label}<textarea name="${name}">${esc(value)}</textarea></label>`;
const fields=items=>`<div class="mg-form-grid">${items.join('')}</div>`;
const selectText=(label,name,items,value,empty)=>select(label,name,items.map(item=>[item,item]),value,empty);
const check=(label,name,checked=false)=>`<label><input type="checkbox" name="${name}"${checked?' checked':''}> ${label}</label>`;
const positiveForm=(form,key)=>toCents(val(form,key));
function optionalCash(form,key){return val(form,key)?positiveForm(form,key):0;}
function signedCash(form,key){const value=val(form,key);return value.startsWith('-')?-toCents(value.slice(1)):toCents(value);}
function date(form,key,optional=false){
  const value=val(form,key);
  if(optional&&!value)return '';
  const match=/^(\d\d)\/(\d\d)\/(\d{4})$/.exec(value);
  const iso=match?`${match[3]}-${match[2]}-${match[1]}`:'';
  requireValue(validDay(iso),'Use uma data válida no formato DD/MM/AAAA.');
  return iso;
}
const statuses={income:[['planned','Prevista'],['confirmed','Confirmada'],['settled','Recebida'],['cancelled','Cancelada']],
  expense:[['planned','Prevista'],['pending','Pendente'],['settled','Paga'],['cancelled','Cancelada']]};
const get=(items,id)=>items.find(item=>item.id===id);
const group=(items,selected)=>items.filter(item=>!item.archived||item.id===selected).map(item=>[item.id,item.name]);

export const personalRoutes=Object.keys(routes);
export function createPersonal({state,commit,render}){
  const initial=today(),month=initial.slice(0,7);
  const ui={mode:'month',start:month+'-01',end:endMonth(month),filters:{},recStart:month+'-01',recEnd:addDays(initial,30),
    calendar:month,calendarDay:initial,calendarKind:'',calendarStatus:'',showPlanned:false};
  const current=()=>state().personal;
  const accountField=(selected='',required=true,name='account',label='Conta')=> select(label,name,group(current().accounts,selected),selected,required?'Selecione':'Sem conta');
  const cardField=(selected='',required=true)=>select('Cartão','card',group(current().cards,selected),selected,required?'Selecione':'Sem cartão');
  function update(operation,message='Registro salvo neste navegador.'){
    const data=structuredClone(current());
    operation(data);
    const persisted=commit({personal:data});
    render();
    notify(persisted===false?'Alteração temporária na demonstração.':message);
  }
  function form(title,items,save,label='Salvar'){
    return dialog(title,Array.isArray(items)?fields(items):items,save,label);
  }
  function promptForm(title,items,operation,label='Salvar'){
    return form(title,items,values=>update(p=>operation(p,values)),label);
  }
  function confirm(title,copy,operation){
    form(title,'<p>'+esc(copy)+'</p>',()=>update(operation),'Confirmar');
  }
  function accountForm(item,picpay=false){
    promptForm(item?'Editar conta':'Cadastrar conta',[
      field('Nome','name',item?.name||(picpay?'PicPay':''),'text','required'),field('Instituição','institution',item?.institution||(picpay?'PicPay':''),'text','required'),
      select('Tipo','type',[['bank','Conta bancária'],['wallet','Carteira digital'],['cash','Dinheiro']],item?.type||(picpay?'wallet':'bank')),
      cash('Saldo inicial','opening',item?.opening),dayField('Data de referência','opened',item?.opened||today(),true),
      field('Cor','color',item?.color||'#B18540','color'),note('Observações','notes',item?.notes)
    ],(p,f)=>saveAccount(p,{name:val(f,'name'),institution:val(f,'institution'),type:val(f,'type'),opening:signedCash(f,'opening'),opened:date(f,'opened'),color:val(f,'color'),notes:val(f,'notes')},item?.id));
  }
  function entryForm(kind,item,occurrence=false,settle=false){
    const status=settle?'settled':item?.status||(kind==='income'?'planned':'pending');
    const types=kind==='income'?current().sources:current().categories;
    const body=[
      field('Descrição','title',item?.title,'text','required'),selectText(kind==='income'?'Fonte de renda':'Categoria','category',types,item?.category),
      cash('Valor','cents',item?.cents),dayField('Competência','date',item?.date||today(),true),dayField('Previsão ou vencimento','due',item?.due||today(),true),
      select('Status','status',statuses[kind],status),dayField('Data efetiva','paid',item?.paid||(settle?today():'')),
      accountField(item?.account,false),...(kind==='expense'?[selectText('Forma de pagamento','method',methods,item?.method)]:[]),
      ...(occurrence&&kind==='expense'?[cardField(item?.card,false)]:[]),note('Observações','notes',item?.notes)
    ];
    promptForm(settle?'Registrar movimentação efetiva':occurrence?'Registrar ocorrência':item?'Editar lançamento':kind==='income'?'Nova receita':'Nova despesa',body,(p,f)=>{
      const status=val(f,'status');
      const input={kind,title:val(f,'title'),cents:positiveForm(f,'cents'),category:val(f,'category'),date:date(f,'date'),due:date(f,'due'),paid:date(f,'paid',true),
        status,account:val(f,'account'),method:val(f,'method'),notes:val(f,'notes'),card:val(f,'card')};
      if(input.method==='Crédito'&&!input.card)throw new Error('Use Compra no cartão para uma despesa no crédito.');
      if(occurrence)materialize(p,item,input);else saveEntry(p,input,item?.id);
    });
  }
  function cardForm(item){
    promptForm(item?'Editar cartão':'Cadastrar cartão',[
      field('Nome','name',item?.name,'text','required'),field('Instituição','institution',item?.institution,'text','required'),cash('Limite total','limit',item?.limit),
      field('Dia de fechamento','close',item?.close,'number','min="1" max="31" required'),field('Dia de vencimento','due',item?.due,'number','min="1" max="31" required'),
      accountField(item?.account,false),field('Cor','color',item?.color||'#AC853F','color')
    ],(p,f)=>saveCard(p,{name:val(f,'name'),institution:val(f,'institution'),limit:positiveForm(f,'limit'),close:Number(val(f,'close')),due:Number(val(f,'due')),account:val(f,'account'),color:val(f,'color')},item?.id));
  }
  function purchaseForm(item,opening=false){
    promptForm(opening?'Fatura de abertura':item?'Editar compra':'Compra no cartão',[
      field('Descrição','title',item?.title||(opening?'Fatura de abertura':''),'text','required'),selectText('Categoria','category',current().categories,item?.category),
      dayField('Data da compra ou referência','date',item?.date||today(),true),cash('Valor total','cents',item?.cents),cardField(item?.card),
      field('Quantidade de parcelas','count',opening?1:item?.parts.length||1,'number','min="1" max="120" required'),
      field('Primeira fatura (AAAA-MM)','first',item?.parts[0]?.month||(opening?today().slice(0,7):'')),
      note('Observações','notes',item?.notes)
    ],(p,f)=>savePurchase(p,{title:val(f,'title'),category:val(f,'category'),date:date(f,'date'),cents:positiveForm(f,'cents'),card:val(f,'card'),
      count:opening?1:Number(val(f,'count')),first:val(f,'first'),notes:val(f,'notes')},item?.id));
  }
  function ruleForm(item,kind='expense',aid=false){
    const old=item?.versions.at(-1);
    const type=old?.kind||(aid?'income':kind);
    promptForm(item?'Editar ocorrências futuras':aid?'Configurar auxílio universitário':'Nova recorrência',[
      select('Tipo','kind',[['expense','Despesa'],['income','Receita']],type),
      field('Descrição','title',old?.title||(aid?'Auxílio universitário':''),'text','required'),
      selectText('Categoria ou fonte','category',[...new Set([...current().categories,...current().sources])],old?.category||(aid?'Auxílio universitário':'')),
      cash('Valor','cents',old?.cents),select('Frequência','frequency',Object.entries(frequencies),old?.frequency||'monthly'),
      dayField('Início','start',old?.start||today(),true),field('Dia de vencimento','day',old?.day||(aid?'':today().slice(8)),'number','min="1" max="31" required'),
      dayField('Encerramento (opcional)','end',old?.end),selectText('Forma de pagamento','method',methods,old?.method),
      accountField(old?.account,false),cardField(old?.card,false),note('Observações','notes',old?.notes)
    ],(p,f)=>saveRule(p,{kind:val(f,'kind'),title:val(f,'title'),category:val(f,'category'),cents:positiveForm(f,'cents'),frequency:val(f,'frequency'),
      start:date(f,'start'),day:Number(val(f,'day')),end:date(f,'end',true),method:val(f,'method'),account:val(f,'account'),card:val(f,'card'),
      notes:val(f,'notes'),paused:old?.paused||false},item?.id));
  }
  function debtForm(item){
    promptForm(item?'Editar dívida':'Nova dívida',[
      field('Nome','name',item?.name,'text','required'),field('Credor','creditor',item?.creditor,'text','required'),
      cash('Valor original','original',item?.original),cash('Saldo devedor inicial','opening',item?.opening),
      dayField('Contratação','date',item?.date||today(),true),dayField('Primeiro vencimento acompanhado','due',item?.due||today(),true),
      field('Quantidade de parcelas','count',item?.count,'number','min="1" max="360" required'),cash('Valor da parcela','installment',item?.installment),
      field('Juros conhecidos','interest',item?.interest),note('Observações','notes',item?.notes)
    ],(p,f)=>saveDebt(p,{name:val(f,'name'),creditor:val(f,'creditor'),original:positiveForm(f,'original'),opening:positiveForm(f,'opening'),
      date:date(f,'date'),due:date(f,'due'),count:Number(val(f,'count')),installment:positiveForm(f,'installment'),interest:val(f,'interest'),notes:val(f,'notes')},item?.id));
  }
  function boxForm(item){
    promptForm(item?'Editar caixinha':'Nova caixinha',[
      field('Nome','name',item?.name,'text','required'),cash('Valor objetivo','target',item?.target),dayField('Prazo (opcional)','due',item?.due),
      accountField(item?.account,false,'account','Conta da reserva virtual'),field('Ícone ou iniciais','icon',item?.icon,'text','maxlength="8"'),
      field('Cor','color',item?.color||'#916AB2','color'),note('Observações','notes',item?.notes)
    ],(p,f)=>saveBox(p,{name:val(f,'name'),target:positiveForm(f,'target'),due:date(f,'due',true),account:val(f,'account'),icon:val(f,'icon'),color:val(f,'color'),notes:val(f,'notes')},item?.id));
  }
  function reconcile(id){
    const receipt=confirmedReceiptEntries(state().finance).find(item=>item.sourceId===id);
    requireValue(receipt,'Recebimento indisponível para conciliar.');
    form('Conciliar recebimento MeuGuru','<p>'+stamp(receipt.date)+' · '+money(receipt.cents)+'</p>'+fields([
      accountField(),select('Como conciliar','mode',[['new','Criar receita'],['existing','Associar receita existente'],['opening','Já incluído no saldo inicial']]),
      select('Receita existente','entryId',current().entries.filter(item=>item.kind==='income'&&settled(item)&&!item.sourceId&&item.cents===receipt.cents)
        .map(item=>[item.id,item.title+' · '+stamp(item.paid)]),'','Selecione se aplicável')
    ]),f=>update(p=>linkReceipt(p,state().finance,id,{account:val(f,'account'),mode:val(f,'mode'),entryId:val(f,'entryId')})),'Conciliar');
  }
  function classify(key){
    const list=current()[key];
    promptForm(key==='sources'?'Fontes de renda':'Categorias de despesas',[
      ...list.map((item,index)=>field(key==='sources'?'Fonte':'Categoria','value-'+index,item,'text','required')),
      field(key==='sources'?'Nova fonte':'Nova categoria','extra')
    ],(p,f)=>{
      const updated=list.map((_,index)=>val(f,'value-'+index));
      const extra=val(f,'extra');
      const all=extra?[...updated,extra]:updated;
      requireValue(all.every(Boolean)&&new Set(all.map(item=>item.toLowerCase())).size===all.length,'Use nomes distintos e preenchidos.');
      const titles=new Map(list.map((item,i)=>[item,updated[i]]));
      const kind=key==='sources'?'income':'expense';
      for(const item of p.entries)if(item.kind===kind)item.category=titles.get(item.category)||item.category;
      for(const rule of p.rules)for(const item of rule.versions)if(item.kind===kind)item.category=titles.get(item.category)||item.category;
      if(kind==='expense')for(const item of p.purchases)item.category=titles.get(item.category)||item.category;
      p[key]=all;
    });
  }
  function budgetForm(month){
    const prior=budgetAt(current(),month);
    promptForm('Orçamento geral mensal',fields([periodFields(month),cash('Limite mensal','cents',prior?.cents),check('Repetir nos meses seguintes','repeat',prior?.repeat)]),(p,f)=>{
      const period=readPeriod(f);
      saveBudget(p,period,positiveForm(f,'cents'),f.has('repeat'));
    });
  }
  function setup(){
    const shortcuts=[['picpay','Conta PicPay'],['card','Cartão'],['opening-invoice','Fatura de abertura'],['budget','Orçamento mensal'],['aid','Auxílio universitário']];
    const chooser=dialog('Configuração inicial opcional','<p>Escolha as etapas que deseja configurar. Você pode voltar aos formulários depois.</p><div class="row">'+shortcuts.map(([id,label])=>button(id,label,id==='budget'?today().slice(0,7):'')).join('')+'</div>',()=>update(p=>{p.prefs.setup=true;}),'Concluir ou ignorar');
    chooser.dataset.pfSetup='true';
  }
  function payment(action,id){
    const p=current();
    const invoice=action==='pay-invoice'?invoices(p).find(item=>item.id===id):null;
    const debt=action==='pay-debt'?get(p.debts,id):null;
    const pending=invoice?.pending??debtPosition(p,debt).pending;
    const recommended=invoice?.pending??Math.min(pending,debt.installment);
    promptForm(invoice?'Registrar pagamento da fatura':'Registrar pagamento da dívida',[
      accountField(invoice?get(p.cards,invoice.card).account:''),dayField('Data efetiva','paid',today(),true),cash('Principal','principal',recommended),
      cash('Juros e encargos','charges',0,false),
      ...(debt?[select('Associar despesa já paga','entryId',p.entries.filter(entry=>entry.kind==='expense'&&settled(entry)&&!entry.ruleId)
        .map(entry=>[entry.id,entry.title+' · '+stamp(entry.paid)+' · '+money(entry.cents)]),'','Registrar nova saída')]:[]),note()
    ],(next,f)=>{
      const input={account:val(f,'account'),paid:date(f,'paid'),principal:positiveForm(f,'principal'),charges:optionalCash(f,'charges'),notes:val(f,'notes')};
      if(invoice)payInvoice(next,id,input);
      else {
        const entry=get(next.entries,val(f,'entryId'));
        if(entry)Object.assign(input,{entryId:entry.id,account:entry.account,paid:entry.paid});
        payDebt(next,get(next.debts,id),input);
      }
      for(const panel of document.querySelectorAll('dialog[data-pf-invoice]'))panel.close();
    });
  }
  function handle(action,id){
    const p=current();
    switch(action){
      case 'setup':setup();break;
      case 'skip':update(next=>{next.prefs.setup=true;});break;
      case 'account':case 'picpay':accountForm(null,action==='picpay');break;
      case 'edit-account':accountForm(get(p.accounts,id));break;
      case 'edit-card':cardForm(get(p.cards,id));break;
      case 'edit-box':boxForm(get(p.boxes,id));break;
      case 'edit-debt':debtForm(get(p.debts,id));break;
      case 'archive-account':case 'archive-card':case 'archive-debt':case 'archive-box':{
        const key={'archive-account':'accounts','archive-card':'cards','archive-debt':'debts','archive-box':'boxes'}[action];
        confirm('Alterar situação','O registro e seu histórico serão preservados.',next=>{
          const item=get(next[key],id);item.archived=!item.archived;
        });break;
      }
      case 'income':case 'expense':entryForm(action);break;
      case 'edit-entry':case 'settle':{
        const item=get(p.entries,id);entryForm(item.kind,item,false,action==='settle');break;
      }
      case 'cancel-entry':
        confirm('Cancelar lançamento','O registro continuará disponível no histórico.',next=>{get(next.entries,id).status='cancelled';});break;
      case 'transfer':
        promptForm('Transferência entre contas',[accountField('',true,'account','Origem'),accountField('',true,'destination','Destino'),cash('Valor','cents'),dayField('Data efetiva','paid',today(),true),note()],
          (next,f)=>transfer(next,{account:val(f,'account'),destination:val(f,'destination'),cents:positiveForm(f,'cents'),paid:date(f,'paid'),notes:val(f,'notes')}));break;
      case 'adjust':
        promptForm('Conciliar saldo',[accountField(id),cash('Saldo bancário conferido','value',balance(p,id)),dayField('Data da conferência','paid',today(),true),note('Justificativa')],
          (next,f)=>{
            const account=val(f,'account'),paid=date(f,'paid');
            adjust(next,{account,paid,cents:signedCash(f,'value')-balance(next,account,paid),notes:val(f,'notes')});
          });break;
      case 'reconcile':reconcile(id);break;
      case 'categories':case 'sources':classify(action);break;
      case 'card':cardForm();break;
      case 'purchase':case 'opening-invoice':purchaseForm(null,action==='opening-invoice');break;
      case 'edit-purchase':purchaseForm(get(p.purchases,id));break;
      case 'advance':
        promptForm('Antecipar parcelas',[field('Fatura de destino (AAAA-MM)','month',today().slice(0,7),'text','required')],
          (next,f)=>advancePurchase(next,get(next.purchases,id),val(f,'month')));break;
      case 'refund':
        promptForm('Registrar estorno na fatura',[field('Fatura do crédito (AAAA-MM)','month',today().slice(0,7),'text','required'),
          dayField('Data do estorno','date',today(),true),cash('Valor estornado','cents'),note('Justificativa')],
          (next,f)=>refundPurchase(next,get(next.purchases,id),val(f,'month'),positiveForm(f,'cents'),val(f,'notes'),date(f,'date')));break;
      case 'cancel-purchase':
        confirm('Cancelar compra','As parcelas sem pagamento serão retiradas da fatura. O registro da compra permanecerá no histórico.',
          next=>cancelPurchase(next,get(next.purchases,id)));break;
      case 'invoice':{
        const invoice=invoices(p).find(item=>item.id===id);
        const panel=form('Detalhes da fatura',invoiceDetails(p,invoice),()=>{},'Fechar');
        panel.dataset.pfInvoice=id;break;
      }
      case 'pay-invoice':case 'pay-debt':payment(action,id);break;
      case 'rule':case 'aid':ruleForm(null,'expense',action==='aid');break;
      case 'edit-rule':ruleForm(get(p.rules,id));break;
      case 'pause-rule':case 'end-rule':
        confirm(action==='end-rule'?'Encerrar recorrência':'Alterar pausa','A alteração afeta as ocorrências de hoje em diante.',next=>{
          const old=get(next.rules,id).versions.at(-1);
          saveRule(next,{...old,paused:action==='end-rule'||!old.paused,...(action==='end-rule'?{end:today()>old.start?today():old.start}:{})},id);
        });break;
      case 'occurrence':{
        const occurrence=occurrences(p,ui.recStart,ui.recEnd).find(item=>item.id===id);
        requireValue(occurrence,'Ocorrência não encontrada.');
        entryForm(occurrence.kind,occurrence,true);break;
      }
      case 'reminders':
        promptForm('Lembretes internos',[...[7,3,1,0,-1].map(day=>check(day===0?'No vencimento':day===-1?'Após vencer':day+' dia(s) antes','day-'+day,p.prefs.reminders.includes(day)))],
          (next,f)=>{next.prefs.reminders=[7,3,1,0,-1].filter(day=>f.has('day-'+day));});break;
      case 'debt':debtForm();break;
      case 'box':boxForm();break;
      case 'reserve':
        promptForm('Movimentar reserva virtual',[select('Movimento','direction',[['deposit','Depositar'],['withdraw','Retirar']]),cash('Valor','cents'),
          dayField('Data','date',today(),true),note(),check('Autorizar acima do saldo livre com justificativa','override')],
          (next,f)=>reserve(next,{box:id,cents:(val(f,'direction')==='withdraw'?-1:1)*positiveForm(f,'cents'),date:date(f,'date'),notes:val(f,'notes'),override:f.has('override')}));break;
      case 'move-box':
        promptForm('Transferir entre caixinhas',[select('Caixinha de destino','target',group(p.boxes.filter(item=>item.id!==id)),'','Selecione'),
          cash('Valor','cents'),dayField('Data','date',today(),true),note()],
          (next,f)=>moveReserve(next,id,val(f,'target'),positiveForm(f,'cents'),date(f,'date'),val(f,'notes')));break;
      case 'budget':budgetForm(id);break;
      case 'copy-budget':
        confirm('Copiar orçamento','O limite do mês anterior substituirá o limite deste mês.',next=>{
          const previous=budgetAt(next,nextMonth(id+'-01',-1).slice(0,7));
          requireValue(previous,'Não há orçamento aplicável no mês anterior.');
          saveBudget(next,id,previous.cents,previous.repeat);
        });break;
      case 'calendar-month':
        ui.calendar=nextMonth(ui.calendar+'-01',Number(id)).slice(0,7);ui.calendarDay=ui.calendar+'-01';render();break;
      case 'calendar-day':ui.calendarDay=id;render();break;
      case 'calendar-today':ui.calendar=today().slice(0,7);ui.calendarDay=today();render();break;
      case 'calendar-link':
        ui.calendar=id.slice(0,7);ui.calendarDay=id;
        if(location.hash==='#calendario-financeiro')render();else location.hash='#calendario-financeiro';
        break;
    }
  }

  function exportReport(f){
    const kind=val(f,'kind'),p=current(),category=val(f,'category');
    const start=date(f,'start'),end=date(f,'end');
    requireValue(start<=end,'Confira a ordem das datas.');
    const during=day=>day>=start&&day<=end;
    const amount=amountCSV;
    let headers,rows;
    if(kind==='annual'){
      headers=['Mês','Receitas','Despesas por competência','Saídas efetivas'];
      rows=[];
      for(let day=start.slice(0,7)+'-01';day<=end;day=nextMonth(day)){
        const from=day<start?start:day,to=endMonth(day.slice(0,7))>end?end:endMonth(day.slice(0,7));
        const data=overview(p,from,to);
        const entries=searchEntries(p,{category}).filter(item=>settled(item)&&item.paid>=from&&item.paid<=to);
        rows.push([monthLabel(day.slice(0,7)),amount(category?sum(entries.filter(item=>item.kind==='income')):data.income),
          amount(category?sum(outlays(p,from,to).filter(item=>item.category===category)):data.spending),
          amount(category?sum(entries.filter(item=>item.kind==='expense')):data.cashOut)]);
      }
    }else if(kind==='credit'){
      headers=['Compra','Categoria','Data','Cartão','Total','Parcelas','Situação'];
      rows=p.purchases.filter(item=>during(item.date)&&(!category||item.category===category))
        .map(item=>[item.title,item.category,stamp(item.date),get(p.cards,item.card).name,amount(item.cents),item.parts.length,item.cancelled?'Cancelada':'Registrada']);
    }else if(kind==='invoice'){
      headers=['Cartão','Vencimento','Total','Pago','Pendente','Encargos','Categoria'];
      rows=invoices(p).filter(item=>during(item.due)&&(!category||item.items.some(line=>line.category===category)))
        .map(item=>[get(p.cards,item.card).name,stamp(item.due),amount(item.total),amount(item.paid),amount(item.pending),amount(item.charges),category]);
    }else if(kind==='debt'){
      headers=['Dívida','Credor','Contratação','Saldo inicial','Pagamentos no recorte','Saldo atual'];
      rows=p.debts.filter(item=>during(item.date)||debtPosition(p,item).rows.some(line=>during(line.paid))).map(item=>{
        const data=debtPosition(p,item);return [item.name,item.creditor,stamp(item.date),amount(item.opening),amount(sum(data.rows.filter(line=>during(line.paid)))),amount(data.pending)];
      });
    }else if(kind==='boxes'){
      headers=['Caixinha','Objetivo','Data','Movimento','Reserva atual','Observações'];
      rows=p.reservations.filter(item=>during(item.date)).map(item=>{
        const box=get(p.boxes,item.box);return [box.name,amount(box.target),stamp(item.date),amount(item.cents),amount(boxBalance(p,box.id)),item.notes];
      });
    }else{
      headers=['Descrição','Tipo','Categoria','Competência','Vencimento','Efetiva','Valor','Conta','Destino','Status','Observações'];
      const selected=searchEntries(p,{category}).filter(item=>kind==='bank'?settled(item)&&during(item.paid):item.kind===kind&&during(item.date));
      rows=selected.map(item=>[item.title,kinds[item.kind],item.category,stamp(item.date),stamp(item.due),item.paid?stamp(item.paid):'',amount(item.cents),
        get(p.accounts,item.account)?.name,get(p.accounts,item.destination)?.name,item.status,item.notes]);
      if(kind==='expense')for(const item of outlays(p,start,end).filter(item=>item.kind==='credit'&&(!category||item.category===category))){
        rows.push([item.title,'Parcela no cartão',item.category,stamp(item.date),stamp(item.due),'',amount(item.cents),'','','Por competência','']);
      }
    }
    const url=URL.createObjectURL(new Blob([csvRows(headers,rows)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='financas-'+kind+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  document.addEventListener('click',event=>{
    const target=event.target.closest('button[data-pf]');
    if(!target||document.querySelector('dialog[open]')&&!target.closest('dialog[open]'))return;
    document.querySelector('#quickMenu').open=false;
    if(target.closest('dialog[data-pf-setup]'))target.closest('dialog').close();
    try{handle(target.dataset.pf,target.dataset.id);}catch(error){notify(error.message);}
  });
  document.addEventListener('submit',event=>{
    const element=event.target;
    if(!element.id?.startsWith('pf-'))return;
    event.preventDefault();
    const f=new FormData(element);
    try{
      switch(element.id){
        case 'pf-period':{
          const mode=val(f,'mode');
          let start=date(f,'start'),end=date(f,'end');
          if(mode==='month'){start=today().slice(0,7)+'-01';end=endMonth(start.slice(0,7));}
          if(mode==='year'){const year=start.slice(0,4);start=year+'-01-01';end=year+'-12-31';}
          requireValue(start<=end,'Confira a ordem das datas.');
          Object.assign(ui,{mode,start,end});render();break;
        }
        case 'pf-entries':{
          const minText=val(f,'min'),maxText=val(f,'max');
          const start=date(f,'start',true),end=date(f,'end',true);
          const min=minText?toCents(minText):0,max=maxText?toCents(maxText):Infinity;
          requireValue(min<=max&&(!end||start<=end),'Confira a ordem das datas e dos valores.');
          ui.filters={query:val(f,'query'),category:val(f,'category'),method:val(f,'method'),status:val(f,'status'),start,end,min,max,minText,maxText};render();break;
        }
        case 'pf-recurrence-period':{
          const start=date(f,'start'),end=date(f,'end');
          requireValue(start<=end,'Confira a ordem das datas.');
          ui.recStart=start;ui.recEnd=end;render();break;
        }
        case 'pf-calendar-filters':
          ui.calendarKind=val(f,'kind');ui.calendarStatus=val(f,'status');ui.showPlanned=f.has('planned');
          update(p=>{p.prefs.agenda=f.has('agenda');});break;
        case 'pf-export':exportReport(f);break;
      }
    }catch(error){element.querySelector('.mg-error').textContent=error.message;}
  });
  return {view:route=>personalView(state(),route,ui)};
}

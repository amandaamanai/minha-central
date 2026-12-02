import { overview as personalOverview } from '../pessoal/report.js';
import { habitOn } from '../vida/model.js';
import { invoices } from '../pessoal/model.js';
import { goalPeriod, sum } from '../ganhos/model.js';
import { totals, ledger } from '../ganhos/report.js';
import { report } from '../meuguru/report.js';
import { money } from '../meuguru/model.js';
import { icon } from '../../components/icons.js';
import { addDays, esc, fmt, hm, parse } from '../../core/utils.js';
import { academicIndicators, selectMission, weekDates } from './data.js';
import { visibleCards } from './preferences.js';

const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const planned = {};
const labels = { task: 'Atividade', lesson: 'Aula', planned:'Bloco planejado',workout:'Treino',habit:'Hábito', session: 'Sessão de estudo', mock: 'Simulado', manual:'Compromisso', exam: 'Prova', rev: 'Revisão', study: 'Estudo planejado', cycle: 'Ciclo de estudos', work:'MeuGuru', correction:'Correção MeuGuru', finance:'Ganhos profissionais', 'personal-finance':'Finanças pessoais' };

export function eventDetails(item) {
  return [labels[item.kind], item.s?.name, item.time, item.date && `Prazo ${fmt(item.date)}`].filter(Boolean).join(' · ');
}

const title = (label, glyph) => `<div class="dash-card-head"><span class="dash-icon">${icon(glyph, 19)}</span><h2>${label}</h2></div>`;
const progress = (percent, label) => `<div class="bar" role="progressbar" aria-label="${label}" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div>`;

function academicCard(area, record) {
  const uni = area === 'uni';
  const label = uni ? 'Universidade' : 'Concurso';
  return `${title(label, uni ? 'grad' : 'target')}
    <div class="dash-metric"><strong>${hm(record.minutes)}</strong><span>de ${hm(record.goal)} hoje</span></div>
    ${progress(record.progress, 'Meta diária de ' + label)}
    <div class="dash-counts">${uni
      ? `<span><b>${record.subjects}</b> disciplinas</span><span><b>${record.reviews}</b> revisões</span><span><b>${record.tasks}</b> atividades pendentes</span><span><b>${record.exams}</b> próximas provas</span>`
      : `<span><b>${record.subjects}</b> matérias</span><span><b>${record.questions}</b> questões</span><span><b>${record.reviews}</b> revisões pendentes</span><span><b>${record.topics}%</b> dos conteúdos</span>`}</div><a href="#${uni?'universidade':'concurso'}" class="quiet-link">Abrir ${label}</a>`;
}

function futureCard([label, glyph, subtitle, route]) {
  return `${title(label, glyph)}<p class="muted small">${subtitle}</p><a class="future-link" href="#${route}">Em uma próxima fase ${icon('chevron', 13)}</a>`;
}

function week(selected, date, events) {
  const counts = new Map();
  for (const event of events) if (!event.done) counts.set(event.date, (counts.get(event.date) || 0) + 1);
  return `<div class="dash-week">
    <button type="button" class="square" data-act="dash-date" data-id="previous" aria-label="Semana anterior">${icon('left', 17)}</button>
    <div class="week">${weekDates(selected).map((day, index) => {
      const count = counts.get(day) || 0;
      return `<button class="wd${day === selected ? ' selected' : ''}${day === date ? ' today' : ''}" data-act="dash-date" data-id="${day}"
         aria-label="${longDate.format(parse(day))}${count ? ', ' + count + (count === 1 ? ' compromisso' : ' compromissos') : ''}" aria-pressed="${day === selected}"${day === date ? ' aria-current="date"' : ''}>
        <span class="wl">${weekdays[index]}</span><span class="wn">${parse(day).getDate()}</span><span class="wdot${count ? ' on' : ''}"></span></button>`;
    }).join('')}</div>
    <button type="button" class="square" data-act="dash-date" data-id="next" aria-label="Próxima semana">${icon('chevron', 17)}</button>
  </div>`;
}

function missionView(item, date, markBar) {
  if (!item) return `${title('Próxima missão', 'target')}<p class="muted">Nenhuma missão pendente.</p><a class="quiet-link" href="#foco">Ir para o cronômetro ${icon('chevron', 15)}</a>`;
  const overdue = (item.kind === 'task' || item.area === 'work') && (item.date < date || item.time && +new Date(item.date + 'T' + item.time) <= Date.now());
  const action = item.kind === 'rev' ? 'review-one' : item.kind === 'cycle' ? 'cycle-focus' : item.kind === 'task' ? 'task-done' : 'studied';
  const work = item.area === 'work';
  const actionLabel = item.kind === 'rev' ? 'Revisar' : item.kind === 'cycle' ? 'Iniciar foco' : 'Concluir';
  return `<div class="row sb">${title('Próxima missão', 'target')}<span class="tag ${overdue ? 'warn' : 'gold'}">${overdue ? 'Em atraso' : item.kind === 'task' || work ? 'Prazo próximo' : 'Prioridade de estudo'}</span></div>
    <h3 class="mission-name">${esc(item.title)}</h3><p class="muted small">${esc(eventDetails(item))}</p>
    ${markBar(item.k?.mark || item.t?.mark, item.s?.color)}
    <div class="row mission-actions">${work ? `<button class="pri sm" data-mg="details" data-id="${item.activityId}">Abrir atividade</button>` : `<button class="pri sm" data-act="${action}" data-id="${item.id}">${actionLabel}</button>`}
    ${item.kind==='task'||item.kind==='study'?`<button class="sm" data-act="mission-focus" data-id="${item.id}">Iniciar estudo</button>`:''}<button class="sm" data-act="mission-skip" data-id="${item.id}">Outra missão</button><button class="sm" data-act="mission-skip" data-id="${item.id}">Adiar nesta sessão</button>
    ${item.kind !== 'cycle' && !work ? `<button class="sm ghost" data-act="mark" data-id="${item.id}">Onde parei</button>` : ''}</div>`;
}

export function dashboardView({ state, demoSession, date, selected, events, reviews, todayItems, plans, focusCard, renderItems, markBar, achievements, streak, expandedIndicators, agendaAreas, excludedMissions }) {
  const professional = report(state.work, date.slice(0,7));
  const reportAcademic = academicIndicators(state, events, reviews, date);
  const [monthStart,monthEnd] = goalPeriod('monthly',date);
  const finance = totals(state.work,state.finance,monthStart,monthEnd);
  const goal = state.finance.goals.find(item=>item.month===date.slice(0,7)) || {monthly:state.work.preferences.goal};
  const nextReleases = ledger(state.work,state.finance).filter(item=>item.type==='forecast' && item.date>=date && item.date<=addDays(date,7));
  const financeCard = (label,value,note) => `${title(label,'wallet')}<div class="dash-metric"><strong>${money(value)}</strong></div><p class="small muted">${note}</p><a class="quiet-link" href="#ganhos">Ver ganhos</a>`;
  const personal=personalOverview(state.personal,monthStart,monthEnd,date);
  const personalCard=(label,value,path,description='')=>`${title(label,'wallet')}<div class="dash-metric"><strong>${money(value)}</strong></div>
    ${description?`<p class="muted small">${description}</p>`:''}<a href="#${path}" class="quiet-link">Abrir finanças</a>`;
  const current = todayItems();
  const hours = new Date().getHours();
  const salutation = hours < 12 ? 'Bom dia' : hours < 18 ? 'Boa tarde' : 'Boa noite';
  const name = state.settings.displayName.trim();
  const academic = item => ['uni','con'].includes(item.area || item.s?.area);
  const category = item => academic(item) ? item.area || item.s.area : item.area === 'work' ? 'work' :
    ['finance','personal-finance'].includes(item.kind) ? 'finance' : item.area === 'con' || item.kind === 'cycle' ? 'con' : 'life';
  const mission = selectMission([...events.filter(event => event.kind === 'task'), ...current.filter(item => item.kind !== 'task')]
    .filter(item => (academic(item) || item.kind==='cycle') && !excludedMissions.has(item.id)), date);
  const upcoming = events.filter(event => !event.done && event.kind === 'exam' && academic(event) && event.date > date && event.date <= addDays(date, 7))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const daily = events.filter(event => event.date === selected && (selected !== date || !['rev','task'].includes(event.kind) || (event.kind === 'task' && event.done && event.k.doneAt !== date)));
  const extra = selected === date ? current : (plans[selected] || []).map(({ t, s }) => ({ id: t.id, kind: 'study', t, s, title: t.name, date: s.exam, period: s.period }));
  const agenda = [...new Map([...daily, ...extra].map(item=>[item.kind+':'+item.id,item])).values()]
    .filter(item => agendaAreas.has(category(item)))
    .sort((a,b)=>Number(Boolean(a.done))-Number(Boolean(b.done))||(a.time||'24:00').localeCompare(b.time||'24:00'));
  const filters = [['uni','Universidade'],['con','Concurso'],['work','Trabalho'],['finance','Finanças'],['life','Vida pessoal'],['all','Todos']];
  const minWeek = state.sessions.filter(session => session.date >= weekDates(date)[0] && session.date <= date).reduce((total, session) => total + session.min, 0);
  const unlocked = achievements.filter(item => item.ok);
  const recent = [...unlocked].filter(item => state.achievementDates[item.n])
    .sort((a, b) => state.achievementDates[b.n] - state.achievementDates[a.n]).slice(0, 2);
  const life=state.life;
  const workoutSummary=life.plans.filter(item=>item.days.includes(parse(date).getDay())&&item.mode!=='Descanso');
  const habits=life.habits.filter(item=>habitOn(item,date));
  const doneHabits=habits.filter(item=>(life.logs.find(log=>log.habit===item.id&&log.date===date)?.value||0)>=item.target).length;
  const renderers = {
    training:()=>`${title('Treinos','activity')}<p>${workoutSummary.length} planejado(s) hoje</p><a href="#treinos">Abrir treinos</a>`,
    habits:()=>`${title('Hábitos','check')}<p>${doneHabits}/${habits.length} concluídos hoje</p><a href="#habitos">Abrir hábitos</a>`,
    'future-health':()=>`${title('Rotina pessoal','heart')}<p>${workoutSummary.length} treino(s) e ${habits.length-doneHabits} hábito(s) pendente(s)</p><a href="#vida">Abrir rotina</a>`,
    work: () => `${title('MeuGuru','briefcase')}<div class="dash-counts"><span><b>${professional.todo}</b> a fazer</span><span><b>${professional.doing}</b> em andamento</span><span><b>${professional.soon}</b> nas próximas 24h</span></div><a href="#meuguru" class="quiet-link">Abrir MeuGuru</a>`,
    earnings: () => `${title('Ganhos profissionais','wallet')}<div class="dash-counts"><span><b>${money(finance.produced)}</b> produzidos no mês</span><span><b>${money(finance.available)}</b> disponíveis para saque</span><span><b>${money(finance.waiting+finance.reached)}</b> aguardando liberação</span><span><b>${money(finance.received)}</b> recebidos no mês</span></div><a href="#ganhos" class="quiet-link">Ver ganhos</a>`,
    'work-production-goal': () => financeCard('Meta mensal de produção',finance.produced,goal?.monthly?'Meta de '+money(goal.monthly):'Meta desativada'),
    'work-receipt-goal': () => financeCard('Meta mensal de recebimentos',finance.received,goal?.receipt?'Meta de '+money(goal.receipt):'Meta desativada'),
    'work-next-release': () => financeCard('Próximas liberações',sum(nextReleases),'Previsões dos próximos sete dias'),
    'work-pending-withdrawals': () => financeCard('Saques pendentes',finance.pending,'Aguardando confirmação de recebimento'),
    finance: () => personalCard('Finanças pessoais',personal.free,'financeiro','Saldo livre · '+money(personal.bills)+' em contas a pagar'),
    'personal-balance': () => personalCard('Saldo disponível',personal.free,'contas'),
    'personal-bills': () => personalCard('Contas a vencer',personal.bills,'calendario-financeiro'),
    'personal-budget': () => personalCard('Orçamento mensal',personal.used,'financeiro',personal.budget?'Limite '+money(personal.budget.cents):'Limite ainda não definido'),
    'personal-invoice': () => personalCard('Fatura atual',sum(invoices(state.personal).filter(item=>item.month===date.slice(0,7)),item=>item.pending),'cartoes'),
    'future-finance': () => personalCard('Caixinhas',personal.reserved,'metas-financeiras'),
    'personal-debts': () => personalCard('Dívidas',personal.debts,'dividas'),
    'personal-projection': () => personalCard('Projeção de saldo',personal.project.amount,'financeiro','Estimativa para o fim do mês'),
    uni: () => academicCard('uni', reportAcademic.uni),
    con: () => academicCard('con', reportAcademic.con),
    mission: () => missionView(mission, date, markBar),
    agenda: () => `<div class="row sb">${title('Agenda integrada', 'cal')}<time datetime="${selected}" class="tag">${longDate.format(parse(selected))}</time></div><div class="row">${filters.map(([key,label])=>`<button class="sm" data-act="agenda-filter" data-id="${key}" aria-pressed="${key==='all'?agendaAreas.size===5:agendaAreas.has(key)}">${label}</button>`).join('')}</div><button class="sm" data-ac="commitment" data-id="${selected}">Novo compromisso</button>${renderItems(agenda)}`,
    overdue: () => {
      const late=events.filter(item=>item.kind==='task'&&academic(item)&&!item.done&&item.date<date);
      return `${title('Atividades atrasadas','file')}<p>${late.length} atividades acadêmicas</p><a href="#atividades-academicas">Ver atividades</a>`;
    },
    upcoming: () => `${title('Próximas provas', 'cal')}${upcoming.length
      ? `<ul class="upcoming-list">${upcoming.map(event => `<li><time datetime="${event.date}">${fmt(event.date)}</time><span>${esc(event.title)}<small>${labels[event.kind]}</small></span></li>`).join('')}</ul>`
      : '<p class="muted small">Nenhuma prova nos próximos 7 dias.</p>'}<a class="quiet-link" href="#agenda">Ver agenda integrada ${icon('chevron', 15)}</a>`,
    reviews: () => `${title('Revisões pendentes', 'repeat')}<div class="dash-metric"><strong>${reviews.length}</strong><span>na fila de hoje</span></div><a class="quiet-link" href="#revisoes">Abrir revisões ${icon('chevron', 15)}</a>`,
    goals: () => `${title('Metas acadêmicas', 'target')}${['uni', 'con'].map(area => `<div class="goal-line theme-${area}"><div class="row sb"><b>${area === 'uni' ? 'Universidade' : 'Concurso'}</b><span>${reportAcademic[area].progress}%</span></div>${progress(reportAcademic[area].progress, 'Meta diária')}</div>`).join('')}`,
    weekly: () => `${title('Progresso semanal', 'chart')}<div class="dash-metric"><strong>${hm(minWeek)}</strong><span>nesta semana</span></div><p class="muted small">${streak} ${streak === 1 ? 'dia seguido' : 'dias seguidos'} de estudo</p><a class="quiet-link" href="#progresso">Ver desempenho ${icon('chevron', 15)}</a>`,
    achievements: () => `${title('Conquistas recentes', 'trophy')}<p class="muted small">${recent.length ? esc(recent.map(item => item.n).join(' · ')) : unlocked.length ? 'Nenhuma conquista recente registrada.' : 'As conquistas aparecem conforme seu progresso.'}</p><a href="#conquistas" class="quiet-link">Ver conquistas ${icon('chevron', 15)}</a>`,
    focus: () => focusCard()
  };
  const region = key => visibleCards(state.dashboard, key).map(card => {
    const theme = { uni: 'uni', con: 'con', mission: 'routine', agenda: 'routine', earnings: 'work', habits: 'training', 'future-finance': 'finance', 'future-health': 'training' }[card.id] || (card.id.startsWith('work-') ? 'work' : card.id.startsWith('personal-')?'finance':card.id);
    const contents = renderers[card.id]?.() ?? futureCard(planned[card.id]);
    return `<section data-card="${card.id}" class="dash-card${planned[card.id] ? ' planned-card' : ''}${['reviews', 'weekly', 'achievements'].includes(card.id) ? ' compact-card' : ''} size-${card.size} theme-${theme}${card.highlight ? ' emphasized' : ''}${card.id === 'focus' ? ' dash-focus' : ' card'}">${contents}</section>`;
  }).join('');
  const hasPlanned = visibleCards(state.dashboard, 'indicators').some(card => planned[card.id]);
  const indicators = region('indicators'), main = region('main'), side = region('side');
  return `<div class="dashboard">
    <section class="card dash-hero theme-routine"><div class="dash-hero-top"><div><p>${longDate.format(parse(date))}</p><h2>${salutation}${name ? ', ' + esc(name) : ''}</h2></div><div class="dash-hero-actions"><button type="button" class="sm today-reset" data-act="dash-date" data-id="today">Hoje</button><span class="dash-icon">${icon('cal', 24)}</span></div></div>
      ${week(selected, date, events)}</section>
    ${demoSession ? '<div class="card demo-alert row sb"><span>Você está vendo uma demonstração temporária.</span><button class="sm" data-act="leave-demo">Remover exemplos e voltar aos meus dados</button></div>' : state.demo ? '<div class="card demo-alert">Este backup já continha dados de exemplo misturados aos estudos. Revise os registros antes de excluir itens.</div>' : ''}
    ${indicators ? `<section aria-label="Indicadores" class="dash-indicators${expandedIndicators ? ' is-expanded' : ''}">${indicators}${hasPlanned ? `<button type="button" class="sm planned-toggle" data-act="toggle-planned" aria-expanded="${expandedIndicators}">${expandedIndicators ? 'Recolher módulos futuros' : 'Ver módulos futuros'} ${icon(expandedIndicators ? 'up' : 'down', 15)}</button>` : ''}</section>` : ''}
    ${main || side ? `<div class="dash-workspace${main && side ? ' with-sidebar' : ''}">${main ? `<div class="dash-primary">${main}</div>` : ''}${side ? `<aside aria-label="Resumo complementar" class="dash-secondary">${side}</aside>` : ''}</div>`
      : indicators ? '' : '<div class="empty">Nenhum cartão visível. Use Personalizar painel para escolher o que aparece aqui.</div>'}
  </div>`;
}

import { icon } from './icons.js';

export const groups = [
  ['principal', 'Principal', 'home', [
    ['hoje', 'Visão geral', 'home'], ['agenda', 'Agenda e planejamento','cal'], ['calendario', 'Calendário integrado', 'cal'], ['minha-rotina','Disponibilidade','clock']
  ]],
  ['estudos', 'Estudos', 'grad', [
    ['uni-group', 'Universidade', 'grad', [
      ['universidade', 'Visão acadêmica', 'grad'], ['semestres','Semestres','cal'], ['horarios', 'Horários de aula', 'cal'],
      ['atividades-academicas', 'Atividades', 'file'], ['provas','Provas','file'], ['plano', 'Plano de estudos', 'cal'],
      ['notas','Notas e médias','chart'], ['frequencia','Frequência','check'], ['historico-academico','Histórico acadêmico','book'], ['desempenho-universidade','Desempenho','chart'], ['extras','Registros anteriores','chart'], ['erros-universidade', 'Caderno de erros', 'book']
    ]],
    ['con-group', 'Concurso', 'target', [
      ['concurso', 'Matérias', 'target'], ['concursos-editais','Concursos e editais','file'], ['edital', 'Edital verticalizado', 'file'],
      ['ciclo', 'Ciclo de estudos', 'repeat'], ['simulados', 'Questões e simulados', 'chart'],
      ['erros-concurso', 'Caderno de erros', 'book'], ['desempenho-concurso','Desempenho','chart']
    ]],
    ['revisoes', 'Revisões', 'repeat'], ['progresso', 'Desempenho', 'chart'], ['foco', 'Cronômetro de foco', 'clock']
  ]],
  ['trabalho', 'Trabalho', 'briefcase', [
    ['meuguru', 'Visão do MeuGuru', 'briefcase'], ['meuguru-atividades', 'Minhas atividades', 'file'],
    ['ia', 'Contas de IA', 'grid'], ['historico-meuguru', 'Histórico', 'book'], ['ganhos', 'Ganhos e recebimentos', 'wallet']
  ]],
  ['financas', 'Finanças', 'wallet', [
    ['financeiro', 'Visão financeira', 'wallet'], ['transacoes', 'Receitas e despesas', 'repeat'],
    ['contas', 'Contas bancárias', 'grid'], ['cartoes', 'Cartões e faturas', 'file'],
    ['recorrencias', 'Contas recorrentes', 'cal'], ['dividas', 'Dívidas', 'file'],
    ['metas-financeiras', 'Caixinhas e metas', 'target'], ['calendario-financeiro', 'Calendário financeiro', 'cal']
  ]],
  ['vida', 'Vida pessoal', 'heart', [
    ['vida', 'Rotina pessoal','heart'], ['treinos', 'Treinos', 'activity'], ['habitos', 'Hábitos', 'check'], ['historico-treinos','Histórico de treinos','book']
  ]],
  ['sistema', 'Sistema', 'sliders', [
    ['conquistas', 'Conquistas', 'trophy'], ['guia', 'Guia', 'book'],
    ['ajustes', 'Configurações', 'sliders'], ['primeiro-uso','Configuração inicial','check'], ['backup', 'Backup de dados', 'download']
  ]]
];

const leaves = entries => entries.flatMap(item => item[3] ? leaves(item[3]) : [item]);
export const allRoutes = [
  ...groups.flatMap(group => leaves(group[3])),
  ['mais', 'Mais', 'dots'],
  ...groups.filter(([id]) => ['estudos', 'trabalho', 'financas'].includes(id)).map(group => group.slice(0, 3))
];

const routeGroups = new Map(groups.flatMap(([id, , , entries]) => leaves(entries).map(([route]) => [route, id])));
export const groupFor = route => routeGroups.get(route) || route;

function link([id, label, glyph], active, count) {
  return `<a href="#${id}" class="nav-link${active ? ' on' : ''}" title="${label}"${active ? ' aria-current="page"' : ''}>${icon(glyph, 19)}<span>${label}</span>${id === 'revisoes' && count ? `<small>${count}</small>` : ''}</a>`;
}
function links(entries, route, count, openChild) {
  return entries.map(item => item[3]
    ? `<button type="button" class="nav-sub" data-act="nav-child" data-id="${item[0]}" aria-expanded="${openChild === item[0]}">${icon(item[2], 17)}<span>${item[1]}</span>${icon('chevron', 14)}</button>${openChild === item[0] ? `<div class="nav-children">${links(item[3], route, count, openChild)}</div>` : ''}`
    : link(item, route === item[0], count)).join('');
}

export function childFor(route) {
  return groups[1][3].find(item => item[3]?.some(([id]) => id === route))?.[0] || '';
}

export function renderNavigation(route, count, openGroup, openChild, collapsed) {
  const desktop = groups.map(([id, label, glyph, entries]) => id === 'principal'
    ? `<div class="nav-group"><p class="nav-label">${label}</p>${links(entries, route, count, openChild)}</div>`
    : `<div class="nav-group"><button type="button" class="nav-group-button${groupFor(route) === id ? ' group-active' : ''}" data-act="nav-group" data-id="${id}" aria-expanded="${!collapsed && openGroup === id}" title="${label}" aria-label="${label}">${icon(glyph, 19)}<span>${label}</span>${icon('chevron', 15)}</button>${!collapsed && openGroup === id ? `<div class="nav-group-links">${links(entries, route, count, openChild)}</div>` : ''}</div>`).join('');
  const mobile = [['hoje','Hoje','home'], ['estudos','Estudos','grad'], ['trabalho','Trabalho','briefcase'], ['financas','Finanças','wallet'], ['mais','Mais','dots']];
  const currentGroup = groupFor(route);
  const active = mobile.some(([id]) => id === currentGroup) ? currentGroup : route === 'hoje' ? 'hoje' : 'mais';
  return { desktop, mobile: mobile.map(item => link(item, active === item[0], 0)).join('') };
}

export function navigationDirectory(route) {
  const selected = groups.find(([id]) => id === route);
  const list = selected ? [selected] : groups;
  return `<div class="directory grid">${list.map(([, label, glyph, entries]) => `<section class="card"><h2>${icon(glyph, 18)} ${label}</h2>${leaves(entries).map(item => link(item, false, 0)).join('')}</section>`).join('')}</div>`;
}

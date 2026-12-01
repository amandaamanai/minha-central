import { icon } from '../../components/icons.js';

const finance = {
  title: 'Finanças pessoais', color: 'finance', icon: 'wallet',
  summary: 'Planeje suas contas e acompanhe o saldo ao longo do mês.',
  items: ['Contas bancárias, saldos e transferências', 'Receitas, despesas e contas recorrentes', 'Cartões de crédito, faturas e compras parceladas', 'Metas de renda e economia e integração com recebimentos do MeuGuru']
};
const wellness = {
  title: 'Treinos e hábitos', color: 'training', icon: 'activity',
  summary: 'Monte uma rotina semanal e acompanhe sua evolução.',
  items: ['Planejamento de treinos e cadastro de exercícios', 'Séries, repetições, duração e registro de conclusão', 'Hábitos personalizados e progresso semanal']
};
const schedules = {
  title: 'Horários de aula', color: 'uni', icon: 'cal',
  summary: 'Os horários recorrentes ficarão disponíveis com a organização por semestre.',
  items: ['Horários recorrentes por disciplina e semestre letivo', 'Integração com provas, atividades e planejamento na agenda']
};
export const futurePages = new Map([
  ['financeiro', finance], ['transacoes', finance], ['contas', finance], ['cartoes', finance], ['metas-financeiras', finance],
  ['treinos', wellness], ['habitos', wellness], ['horarios', schedules]
]);

export function futureView(page, title) {
  return `<article class="card future-page theme-${page.color}"><span class="dash-icon">${icon(page.icon, 25)}</span>
    <h2>${title === page.title ? page.title : title + ' · ' + page.title}</h2>
    <p>${page.summary}</p><div class="future-notice">Disponível em uma próxima fase.</div>
    <h3>O que está planejado</h3><ul>${page.items.map(item => `<li>${item}</li>`).join('')}</ul></article>`;
}

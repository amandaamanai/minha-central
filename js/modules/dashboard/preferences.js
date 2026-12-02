export const cards = [
  ['uni', 'Universidade', 'estudos', 'indicators'],
  ['con', 'Concurso', 'estudos', 'indicators'],
  ['work', 'MeuGuru', 'trabalho', 'indicators'],
  ['earnings', 'Ganhos profissionais', 'trabalho', 'indicators'],
  ['finance', 'Finanças pessoais', 'financas', 'indicators'],
  ['training', 'Treinos', 'vida', 'indicators'],
  ['habits', 'Hábitos', 'vida', 'indicators'],
  ['mission', 'Próxima missão', 'principal', 'main'],
  ['agenda', 'Agenda diária', 'principal', 'main'],
  ['upcoming', 'Próximos compromissos', 'principal', 'side'],
  ['reviews', 'Revisões pendentes', 'estudos', 'side'],
  ['goals', 'Metas acadêmicas', 'estudos', 'side'],
  ['focus', 'Cronômetro de foco', 'estudos', 'side'],
  ['weekly', 'Progresso semanal', 'estudos', 'side'],
  ['achievements', 'Conquistas recentes', 'estudos', 'side'],
  ['work-production-goal', 'Meta mensal de produção', 'trabalho', 'side'],
  ['work-receipt-goal', 'Meta mensal de recebimentos', 'trabalho', 'side'],
  ['work-next-release', 'Próximas liberações', 'trabalho', 'side'],
  ['work-pending-withdrawals', 'Saques pendentes de confirmação', 'trabalho', 'side'],
  ['personal-balance', 'Saldo disponível', 'financas', 'side'],
  ['personal-bills', 'Contas a vencer', 'financas', 'side'],
  ['personal-budget', 'Orçamento mensal', 'financas', 'side'],
  ['personal-invoice', 'Fatura atual', 'financas', 'side'],
  ['personal-debts', 'Dívidas', 'financas', 'side'],
  ['personal-projection', 'Projeção de saldo', 'financas', 'side'],
  ['future-finance', 'Caixinhas', 'financas', 'side'],
  ['future-health', 'Metas de hábitos e treinos', 'vida', 'side'],
  ['overdue','Atividades acadêmicas atrasadas','estudos','side']
];

export const modules = [
  ['principal', 'Organização'], ['estudos', 'Estudos'], ['trabalho', 'Trabalho'],
  ['financas', 'Finanças'], ['vida', 'Vida pessoal']
];
const futureModules = new Set(['vida']);
export const sizes = [['small', 'Pequeno'], ['medium', 'Médio'], ['wide', 'Amplo']];
const validSizes = new Set(sizes.map(([id]) => id));

export function defaultDashboard(mode = 'academic') {
  return {
    showFutureCards: true,
    modules: Object.fromEntries(modules.map(([id]) => [id, true])),
    cards: cards.map(([id, , module, region]) => ({
      id, visible: mode === 'complete' || ['principal','estudos'].includes(module) && id !== 'achievements', size: region === 'indicators' ? 'small' : 'medium', highlight: id === 'uni' || id === 'con'
    }))
  };
}

export function normalizeDashboard(value) {
  const defaults = defaultDashboard();
  const remaining = new Map(defaults.cards.map(card => [card.id, card]));
  const ordered = [];
  for (const card of Array.isArray(value?.cards) ? value.cards : []) {
    if (!remaining.has(card?.id)) continue;
    const initial = remaining.get(card.id);
    ordered.push({
      id: card.id,
      visible: typeof card.visible === 'boolean' ? card.visible : initial.visible,
      highlight: typeof card.highlight === 'boolean' ? card.highlight : initial.highlight,
      size: validSizes.has(card.size) ? card.size : initial.size
    });
    remaining.delete(card.id);
  }
  return {
    showFutureCards: value?.showFutureCards !== false,
    modules: Object.fromEntries(modules.map(([id]) => [id, value?.modules?.[id] !== false])),
    cards: [...ordered, ...remaining.values()]
  };
}

const definitions = new Map(cards.map(definition => [definition[0], definition]));

export function moveCard(layout, id, before) {
  const region = definitions.get(id)?.[3];
  if (id === before || !region || definitions.get(before)?.[3] !== region) return layout;
  const item = layout.cards.find(card => card.id === id);
  if (!item || !layout.cards.some(card => card.id === before)) return layout;
  const reordered = layout.cards.filter(card => card.id !== id);
  const target = reordered.findIndex(card => card.id === before);
  reordered.splice(target, 0, item);
  return { ...layout, cards: reordered };
}

export function shiftCard(layout, id, direction) {
  const region = definitions.get(id)?.[3];
  const peers = layout.cards.filter(card => definitions.get(card.id)?.[3] === region);
  const index = peers.findIndex(card => card.id === id);
  const neighbor = peers[index + direction]?.id;
  if (index < 0 || !neighbor) return layout;
  return direction < 0 ? moveCard(layout, id, neighbor) : moveCard(layout, neighbor, id);
}

export function visibleCards(layout, region) {
  return layout.cards.filter(card => {
    const definition = definitions.get(card.id);
    return card.visible && definition?.[3] === region && layout.modules[definition[2]]
      && (layout.showFutureCards !== false || !futureModules.has(definition[2]));
  });
}

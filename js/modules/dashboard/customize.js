import { icon } from '../../components/icons.js';
import { cards, modules, sizes, defaultDashboard, moveCard, shiftCard } from './preferences.js';

export function openCustomizer(initial, apply, previous) {
  let draft = structuredClone(initial);
  let dragged = '';
  const definitions = new Map(cards.map(card => [card[0], card]));
  const dialog = document.createElement('dialog');
  dialog.className = 'customize-dialog';
  dialog.setAttribute('aria-labelledby', 'customize-title');
  dialog.innerHTML = `<form method="dialog">
    <div class="customize-header"><div><h2 id="customize-title">Personalizar painel</h2><p class="muted small">Escolha os módulos e reorganize os cartões em cada região.</p></div><button value="cancel" aria-label="Fechar personalização">Fechar</button></div>
    <div class="customize-body"></div>
    <div class="customize-footer"><button type="button" data-preset="academic">Painel acadêmico</button><button type="button" data-preset="complete">Painel completo</button>${previous?'<button type="button" data-preset="previous">Restaurar disposição anterior</button>':''}<output class="sr-only" aria-live="polite"></output><button class="pri" value="save">Salvar painel</button></div>
  </form>`;
  const body = dialog.querySelector('.customize-body');
  const announce = message => { dialog.querySelector('output').textContent = message; };
  function render(focusId, direction) {
    const position = body.scrollTop;
    body.innerHTML = `<fieldset class="module-options"><legend>Módulos no painel</legend>${modules.map(([id, label]) => `<label><input type="checkbox" data-module="${id}"${draft.modules[id] ? ' checked' : ''}> ${label}</label>`).join('')}<label class="future-option"><input type="checkbox" data-show-future${draft.showFutureCards ? ' checked' : ''}> Exibir cartões de módulos futuros</label></fieldset>
    ${[['indicators','Indicadores'],['main','Agenda e tarefas'],['side','Coluna complementar']].map(([region, label]) => {
      const entries = draft.cards.filter(card => definitions.get(card.id)[3] === region);
      return `<fieldset class="card-options"><legend>${label}</legend>${entries.map((card, i) => {
        const name = definitions.get(card.id)[1];
        return `<div class="customize-row" data-card-id="${card.id}">
          <div class="customize-row-title"><span class="drag-handle" draggable="true" title="Arrastar ${name}">${icon('grip', 18)}</span><label><input type="checkbox" data-field="visible"${card.visible ? ' checked' : ''}> ${name}</label></div>
          <div class="customize-controls"><label><span class="sr-only">Tamanho de ${name}</span><select data-field="size">${sizes.map(([id, size]) => `<option value="${id}"${card.size === id ? ' selected' : ''}>${size}</option>`).join('')}</select></label>
          <label><input type="checkbox" data-field="highlight"${card.highlight ? ' checked' : ''}> Destaque</label>
          <button type="button" class="square" data-shift="-1" aria-label="Mover ${name} para cima"${i === 0 ? ' disabled' : ''}>${icon('up', 17)}</button>
          <button type="button" class="square" data-shift="1" aria-label="Mover ${name} para baixo"${i === entries.length - 1 ? ' disabled' : ''}>${icon('down', 17)}</button></div></div>`;
      }).join('')}</fieldset>`;
    }).join('')}`;
    body.scrollTop = position;
    if (focusId) {
      const row = body.querySelector(`[data-card-id="${focusId}"]`);
      (row.querySelector(`[data-shift="${direction}"]:enabled`) || row.querySelector('button:enabled'))?.focus({ preventScroll: true });
    }
  }
  dialog.addEventListener('change', ({ target }) => {
    if (target.hasAttribute('data-show-future')) draft.showFutureCards = target.checked;
    if (target.dataset.module) draft.modules[target.dataset.module] = target.checked;
    if (target.dataset.field) {
      const card = draft.cards.find(item => item.id === target.closest('[data-card-id]').dataset.cardId);
      card[target.dataset.field] = target.type === 'checkbox' ? target.checked : target.value;
    }
  });
  dialog.addEventListener('click', ({ target }) => {
    const preset = target.closest('[data-preset]')?.dataset.preset;
    if (preset) { draft = preset === 'previous' ? structuredClone(previous) : defaultDashboard(preset); render(); announce('Configuração padrão restaurada.'); }
    const move = target.closest('[data-shift]');
    if (!move) return;
    const id = move.closest('[data-card-id]').dataset.cardId;
    draft = shiftCard(draft, id, Number(move.dataset.shift));
    render(id, move.dataset.shift);
    announce(definitions.get(id)[1] + ' movido.');
  });
  const rowOf = target => target.closest('[data-card-id]');
  dialog.addEventListener('dragstart', event => {
    if (!event.target.closest('.drag-handle')) return;
    dragged = rowOf(event.target).dataset.cardId;
    event.dataTransfer.setData('text/plain', dragged);
    event.dataTransfer.effectAllowed = 'move';
  });
  dialog.addEventListener('dragover', event => {
    const row = rowOf(event.target);
    if (row && dragged && definitions.get(dragged)[3] === definitions.get(row.dataset.cardId)[3]) event.preventDefault();
  });
  dialog.addEventListener('drop', event => {
    const row = rowOf(event.target);
    if (!dragged || !row) return;
    event.preventDefault();
    const target = row.dataset.cardId;
    const bounds = row.getBoundingClientRect();
    const after = event.clientY > bounds.top + bounds.height / 2;
    const peers = draft.cards.filter(card => definitions.get(card.id)[3] === definitions.get(target)[3] && card.id !== dragged);
    const next = peers[peers.findIndex(card => card.id === target) + 1];
    if (dragged !== target && after && !next && definitions.get(dragged)[3] === definitions.get(target)[3]) {
      const updated = moveCard(draft, dragged, target);
      draft = shiftCard(updated, dragged, 1);
    } else {
      draft = moveCard(draft, dragged, after ? next?.id : target);
    }
    dragged = '';
    render();
  });
  dialog.addEventListener('dragend', () => { dragged = ''; });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue === 'save') apply(draft);
    document.querySelector('[data-act="customize"]')?.focus();
  });
  document.body.append(dialog);
  render();
  dialog.showModal();
}

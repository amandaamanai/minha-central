import { esc, today, fmtFull, diff } from '../../core/utils.js';

import { VERSION } from '../../core/state.js';

export function createView({ state, isDemo }) {
  function vSet(){
    const st=state().settings,f=(id,l,v,h,ex)=>`<div><label for="${id}">${l}</label><input id="${id}" data-set="${id}" type="${ex||'number'}" value="${esc(v)}"${ex?'':' min="1"'}>${h?`<div class="hint">${h}</div>`:''}</div>`;
    return `<div class="stack"><div class="card"><h2>Perfil</h2><div class="row"><a href="#primeiro-uso">Configuração inicial</a>
    <label><input type="checkbox" data-privacy${st.privacy==='on'?' checked':''}> Ocultar valores monetários nas páginas</label></div><div class="fields" style="margin-top:12px">${f('displayName','Nome de exibição (opcional)',st.displayName,'Aparece na saudação deste navegador.','text')}</div></div><div class="card"><h2>Metas diárias</h2><div class="fields" style="margin-top:12px">${f('uniGoal','Universidade (minutos por dia)',st.uniGoal)}${f('conGoal','Concurso (minutos por dia)',st.conGoal)}</div></div>
    <div class="card"><h2>Concurso</h2><div class="fields" style="margin-top:12px">${f('conName','Nome da trilha',st.conName,'Ex.: Concurso, TRT, Polícia Federal','text')}${f('conDate','Data da prova',st.conDate,'Deixe vazio enquanto não houver edital.','date')}</div></div>
    <div class="card"><h2>Revisão espaçada</h2><p class="muted small" style="margin:4px 0 12px">Cada revisão você avalia como Esqueci, Difícil, Bom ou Fácil, e o intervalo seguinte se ajusta. Aqui ficam os pontos de partida.</p><div class="fields">${f('i1','Primeira revisão (dias após estudar)',st.i1)}${f('i2','Segunda revisão (dias, se for Bom)',st.i2)}${f('maxI','Intervalo máximo (dias)',st.maxI,'Se houver data de prova, as revisões terminam um dia antes dela.')}</div></div>
    <div class="card"><h2>Cronômetro de foco</h2><div class="fields" style="margin-top:12px">${f('focus','Foco (minutos)',st.focus)}${f('brk','Pausa (minutos)',st.brk)}</div></div>
    <div class="card"><h2>Ciclo de estudos (concurso)</h2><div class="fields" style="margin-top:12px">${f('cycleMin','Duração de uma rodada (minutos)',st.cycleMin,'Ex.: 600 equivale a 10 horas, divididas entre as matérias conforme o peso.')}</div></div>
    ${backupView()}</div>`;

  }
  const backupDetails=()=>{
    const prefs=state().backupPrefs, limit=prefs.reminder==='weekly'?7:30;
    return `<p>Minha Central v1.0.0 · Esquema ${VERSION} · Último backup: ${prefs.last?fmtFull(prefs.last):'nenhum registrado'}</p>
      <label>Lembrete interno <select data-backup-reminder>${[['off','Desativado'],['weekly','Semanal'],['monthly','Mensal']].map(([value,label])=>`<option value="${value}"${prefs.reminder===value?' selected':''}>${label}</option>`).join('')}</select></label>
      ${prefs.reminder!=='off'&&(!prefs.last||diff(today(),prefs.last)>=limit)?'<p class="pf-warning">Exporte uma cópia atualizada dos dados.</p>':''}`;
  };
  const backupView = () => isDemo() ? '<div class="card"><p>A demonstração é temporária.</p><button data-act="leave-demo">Remover exemplos e voltar aos meus dados</button></div>' : `<div class="card"><h2>Dados</h2>${backupDetails()}<div class="row" style="margin-top:10px"><button data-act="backup-export">Exportar backup</button><button data-act="backup-import">Importar backup</button><input id="backup-file" type="file" accept=".json,application/json" hidden><button data-act="demo">Carregar dados de exemplo</button><button class="danger" data-act="reset">Apagar dados acadêmicos</button></div><p class="hint">Os exemplos abrem em uma sessão temporária separada dos seus registros.</p></div>`;
  return { vSet, backupView };
}

# Minha Central

Aplicativo de organização pessoal com visão geral personalizável, agenda integrada e ferramentas de estudo universitário e de concurso. O MeuGuru reúne atividades profissionais, contas de IA, prazos e histórico de entregas. Finanças pessoais e vida pessoal apresentam os recursos planejados. O planejamento das próximas fases está no [roadmap](docs/roadmap.md).

## Visão geral e navegação

- Use a semana de segunda a domingo para selecionar o dia da agenda. **Hoje** volta à data atual. A **Próxima missão** usa prazos, revisões e conteúdos de estudo.
- Em **Personalizar painel**, escolha os módulos e os cartões, mude o tamanho e o destaque e reorganize cada região por arrastar ou pelos botões de mover. Use **Salvar painel** para aplicar, inclusive após restaurar o padrão. Use **Exibir cartões de módulos futuros** para alterná-los de uma vez, preservando as escolhas individuais. No celular, os indicadores de módulos futuros ficam acessíveis por **Ver módulos futuros**.
- No desktop, recolha o menu lateral pelo botão inferior. No celular, use **Hoje**, **Estudos**, **Trabalho**, **Finanças** e **Mais**. A opção **Mais** lista todas as áreas.
- Use **+ Novo** para cadastrar disciplinas, matérias, atividades, tempo, questões e simulados. Em **Configurações**, o nome de exibição é opcional e aparece na saudação.

## Universidade e Concurso

A Visão geral começa no **Painel acadêmico**, com Universidade, Concurso e Agenda integrada. A personalização oferece um painel completo, seleção individual de cartões e recuperação da configuração anterior quando houve migração. A semana permite selecionar o dia e alternar categorias da agenda.

Em **Universidade**, cadastre e ative um semestre e vincule suas disciplinas. Disciplinas legadas ficam sem semestre até que você faça essa associação. Horários respeitam o período letivo e aceitam cancelamentos ou remarcações individuais. Avaliações podem compartilhar conteúdos. A tela de notas separa resultados registrados e simulações, e a frequência usa a unidade escolhida por disciplina.

Em **Concurso**, matérias, conteúdos, questões, revisões e simulados funcionam em preparação contínua. Editais são opcionais. O ciclo pode ser proporcional ou adaptativo e mantém as sessões registradas.

Confira o [guia acadêmico](docs/academico.md) para as regras de migração e cálculo.

## MeuGuru

- Em **Trabalho → MeuGuru**, selecione mês e ano para examinar a produção, a média por entrega e os gráficos. Prazos atuais e correções pendentes continuam visíveis ao consultar outro período.
- Em **Minhas atividades** ou **+ Novo**, cadastre título, prazo local no formato DD/MM/AAAA HH:MM e valor líquido. Os detalhes opcionais incluem categorias, links, contas e checklist. Use **Categorias** para criar ou renomear categorias.
- Pesquise pelo título ou código acima do Kanban, veja o total dos cartões por coluna e, se quiser, oculte as entregas anteriores ao dia atual. O histórico continua disponível. Arraste cartões entre as colunas ou use o seletor de status. Confirme a entrega efetiva ao finalizar. A previsão inicial usa sete dias corridos mantendo o horário local. Reabrir uma entrega retira seu valor do produzido e registra as datas anteriores no histórico.
- Em **Contas de IA**, adicione ferramentas e associe vários e-mails a uma atividade. Expanda as contas por ferramenta e use **Copiar e-mail**. Contas inativas permanecem no histórico. Guarde senhas, chaves, tokens e cookies fora do aplicativo.
- Em **Histórico**, consulte um mês ou ano por cadastro ou entrega e exporte CSV com os filtros ativos. Os arquivos CSV e JSON podem conter links, e-mails e valores. Guarde-os em local privado.
- Correções ficam vinculadas à entrega, sem nova cobrança automática. Confira as datas e confirme manualmente a liberação em Ganhos e recebimentos após verificar a plataforma. Alertas de prazo são atualizados enquanto a página está aberta.

## Ganhos e recebimentos

Em **Trabalho → Ganhos e recebimentos**, use **Resumo**, **Liberações**, **Saques**, **Calendário**, **Metas** e **Histórico**. O resumo separa os fluxos do período dos saldos atuais.

1. Finalize uma atividade no MeuGuru e registre a data efetiva de entrega. As entregas cadastradas antes da Fase 04 entram na conferência com sua previsão, que pode ser ajustada mediante justificativa.
2. Em **Liberações**, confirme uma entrega por vez ou selecione várias com a mesma data efetiva. Se houver diferença no valor, informe o valor confirmado e o motivo. Excedentes ficam em conferência e fora do saldo sacável. O valor original da atividade continua no histórico.
3. Em **Saques**, registre uma solicitação já feita na plataforma usando os valores disponíveis. Use **Registrar saque integral** para preencher todas as atividades e os valores disponíveis. Ajuste as alocações quando quiser registrar um saque parcial.
4. Confirme o recebimento efetivo por saque. Os valores parciais mantêm o restante pendente. Um valor acima do saldo exige observação. A diferença permanece no histórico, separada dos valores conciliados. Para corrigir a data de uma solicitação, estorne o recebimento se houver, cancele a solicitação com justificativa e registre novamente com a data correta.
5. Cancele o saldo pendente ou estorne uma confirmação com justificativa. As alocações e o histórico são preservados. Atividades com liberação vinculada podem ser arquivadas. Alterações do valor original, reabertura e exclusão ficam bloqueadas para preservar os vínculos.

O calendário apresenta totais separados por tipo de evento e atalhos para as previsões de 7, 15 e 30 dias. Em **Calendário** ou na **Agenda integrada**, ative os tipos que deseja ver também na agenda. Previsões financeiras ficam fora da Próxima missão. Em **Metas**, configure valores por mês e os dias habituais de trabalho, copie a configuração do mês anterior e compare a projeção estatística com o saldo de saques previstos. Em **Histórico**, use os filtros e exporte CSVs separados de atividades, saques e recebimentos.

Os registros são manuais e locais. A Minha Central guarda o destino em texto opcional, sem conectar à plataforma ou a bancos. O histórico de saques e estornos permite reconciliar os valores. Cada recebimento tem um identificador estável para futura integração bancária. Proteja os CSVs e o backup JSON, que podem conter dados financeiros.

As capturas da Fase 04 foram feitas com um relógio simulado em 06/01/2027 para verificar uma entrega de dezembro com liberação em janeiro. As telas publicadas usam a data e o horário do dispositivo.

## Finanças pessoais

O menu **Financeiro pessoal** reúne contas bancárias, receitas e despesas, cartões e faturas, recorrências, dívidas, caixinhas e um calendário. A configuração inicial é opcional. É possível começar com uma conta PicPay e cadastrar o saldo real informado pelo usuário. O orçamento geral, o cartão, a fatura em aberto e a recorrência do auxílio universitário são configuráveis separadamente.

Em **Ganhos e recebimentos**, selecione uma conta ao confirmar um recebimento para conciliá-lo automaticamente. Recebimentos anteriores podem ser conciliados em **Contas bancárias**. A aplicação oferece relatórios CSV e inclui os dados pessoais no backup JSON. Os dados são locais e as operações bancárias são registradas manualmente.

Consulte as [regras de finanças pessoais](docs/regras-financas-pessoais.md) para detalhes de conciliação, faturas e projeções.

## Rotina, treinos e hábitos

Em **Disponibilidade semanal**, cadastre horários para estudar, trabalhar, treinar e descansar. Em **Agenda e planejamento**, consulte dias e semanas, cadastre compromissos e gere sugestões. Revise e aceite apenas os blocos desejados. A área de vida pessoal reúne exercícios, planos, histórico de treinos e hábitos com registros manuais por dia.

No primeiro uso, abra **Configuração inicial** e escolha quais módulos preencher. Em **Backup de dados**, exporte um JSON e guarde-o em lugar privado. A importação mostra um resumo e oferece exportação do estado atual antes da confirmação.

- [Planejamento](docs/planejamento.md)
- [Arquitetura e proteção de dados](docs/arquitetura.md)
- [Testes e recuperação](docs/testes.md)
- [Histórico de alterações](CHANGELOG.md)

## Tecnologias

HTML5, CSS3 e JavaScript puro em ES Modules. O aplicativo usa LocalStorage e pode ser instalado como PWA em navegadores compatíveis. Node.js serve para executar os testes e o servidor de desenvolvimento. Para hospedar, basta servir os arquivos estáticos.

## Executar e testar

Use Node.js 24, a mesma versão configurada no GitHub Actions. Na raiz do projeto, execute:

```sh
npm start
npm test
```

Abra `http://localhost:3000`. Para simular os caminhos de um projeto do GitHub Pages:

```sh
CENTRAL_BASE=/minha-central/ npm start
```

Nesse caso, abra `http://localhost:3000/minha-central/`. Use a mesma porta e origem nas próximas sessões para acessar os mesmos dados. Os módulos JavaScript exigem um servidor HTTP.

## Organização

| Caminho | Responsabilidade |
| --- | --- |
| `index.html` e `css/` | Estrutura da página, tokens de estilo, layout, componentes e regras responsivas |
| `assets/` | Ícones da PWA e fonte Manrope local |
| `js/app.js` | Inicialização, interação e telas de estudo compartilhadas do protótipo |
| `js/core/` | Roteamento, versão do estado, persistência, validação e utilitários |
| `js/components/` | Ícones e diálogos reutilizados pelas telas |
| `js/modules/` | Revisão, ciclo de concurso, planejamento e registros acadêmicos, calendário, progresso, conquistas e ajustes |
| `tests/` e `tools/` | Testes do Node e servidor local |
| `manifest.webmanifest` e `sw.js` | Instalação e cache para uso offline |
| `.github/workflows/pages.yml` | Testes no PR e publicação de arquivos estáticos após integração à `main` |

O [inventário do protótipo](docs/inventario.md) registra os fluxos usados como referência.

## Backups e migração

Em **Sistema → Backup de dados** no desktop ou **Mais → Backup de dados** no celular, use **Exportar backup** para salvar um JSON da sessão. Para restaurar, use **Importar backup**, selecione o JSON e confirme a substituição. Exporte uma cópia dos dados atuais antes de importar outro arquivo.

**Carregar dados de exemplo** abre uma demonstração isolada na aba. Use **Remover exemplos e voltar aos meus dados** ou recarregue a página para voltar aos registros pessoais. Backups antigos que já misturaram exemplos e registros de estudo precisam de revisão individual antes de excluir itens.

Os backups incluem as preferências do dashboard e do menu, o nome de exibição e os registros do MeuGuru e seus lançamentos financeiros, além das finanças pessoais. A aplicação importa backups dos esquemas 1 a 8. Na mesma origem, a chave `minha-central-v2` continua a ser usada para localizar os dados da Fase 01. A leitura migra o estado para o esquema 8 em memória e a próxima gravação persiste o novo formato. Se a chave da Fase 01 estiver ausente, a aplicação consulta a chave legada `painel-estudos-v1` e preserva essa entrada.

Se mudar de domínio, protocolo, porta, perfil ou dispositivo, os dados da outra origem não são acessíveis. Caso os dados só estejam no navegador anterior, mantenha o protótipo acessível e exporte o valor da chave `painel-estudos-v1` pelas ferramentas de armazenamento do próprio navegador. Salve esse valor como JSON em local privado e importe pela Minha Central. Dados disponíveis apenas na nuvem anterior precisam primeiro chegar ao navegador do protótipo.

## Privacidade e limites

Os registros ficam no perfil e na origem atual do navegador. O armazenamento pode falhar por falta de espaço, bloqueio do navegador ou remoção dos dados do site. Se uma gravação falhar, o aviso no topo informa o problema. Exporte um backup antes de fechar ou recarregar a página para guardar o que estiver na sessão. Ao detectar uma alteração já gravada por outra aba, a aplicação recusa salvar sobre ela. Use uma aba por vez para editar.

Os backups são JSON em texto simples. Guarde-os em local privado. Evite registrar senhas ou credenciais e mantenha backups, dados pessoais e arquivos de demonstração pessoais fora do repositório. Links de materiais abrem os sites externos correspondentes. O cache da PWA armazena os arquivos do aplicativo, enquanto os registros continuam no LocalStorage.

## GitHub Pages

1. Em **Settings → Pages**, em **Build and deployment**, selecione **GitHub Actions**. A disponibilidade do Pages em repositórios privados depende do plano da conta.
2. Abra a revisão com destino à `main` e integre pelo GitHub após a aprovação. O fluxo publica somente após um push na `main` e após passar nos testes.
3. Confira a execução em **Actions** e use a URL indicada pelo ambiente `github-pages`.

Os caminhos da PWA são relativos e funcionam no subdiretório do projeto. O service worker consulta a rede antes do cache e permite carregar a interface sem rede após a primeira visita bem-sucedida. Ao alterar os arquivos da PWA, atualize a lista de recursos e a versão do cache em `sw.js`. Uma nova versão do worker é ativada quando as páginas controladas pela anterior são fechadas. A instalação depende dos recursos oferecidos pelo navegador.

## Adicionar um módulo

1. Crie as regras de negócio e a tela em `js/modules/<módulo>/`. Mantenha os cálculos puros quando possível e compartilhe estilos, ícones e formulários.
2. Registre a navegação em `js/app.js` e mantenha os acessos ao LocalStorage em `js/core/storage.js`.
3. Quando o esquema mudar, atualize a versão, os valores padrão, a validação e a migração. Adicione testes para ler backups da versão anterior.
4. Para integrar um módulo à agenda, forneça eventos com data, categoria, título, conclusão e horário ou período quando existirem. Use o modelo de `js/modules/dashboard/data.js` como referência. As disciplinas aceitam vínculo opcional por identificador de semestre para uma expansão futura.
5. Inclua os novos arquivos estáticos no cache da PWA. Confira os fluxos em desktop e celular antes de abrir o PR.

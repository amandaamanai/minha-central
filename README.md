# Minha Central

Aplicativo de organização pessoal para acompanhar estudos universitários e de concurso. Esta fase reorganiza o protótipo Painel de Estudos e mantém suas ferramentas. O planejamento das próximas fases está no [roadmap](docs/roadmap.md).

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

Em **Ajustes → Dados**, use **Exportar backup** para salvar um JSON da sessão. Para restaurar, use **Importar backup**, selecione o JSON e confirme a substituição. Exporte uma cópia dos dados atuais antes de importar outro arquivo.

Quando estiver rodando na mesma origem do protótipo, a primeira leitura usa a chave `painel-estudos-v1` se a chave nova ainda não existir. O aplicativo valida e migra os dados em memória. A primeira gravação usa `minha-central-v2`. A entrada legada permanece disponível no navegador. A migração trata os backups no formato da versão 1 do protótipo.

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
4. Inclua os novos arquivos estáticos no cache da PWA. Confira os fluxos em desktop e celular antes de abrir o PR.

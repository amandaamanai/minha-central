# Arquitetura e dados

O aplicativo é estático e usa HTML, CSS e ES Modules. `js/app.js` conecta o roteador e as ações legadas aos módulos de estudos, MeuGuru, finanças, agenda e vida pessoal. Os módulos novos separam validação e cálculos de formulários e renderização. O planejador consulta adaptadores de eventos e grava somente seus próprios blocos. A conciliação do MeuGuru e os saldos usam os modelos financeiros existentes.

A chave `minha-central-v2` permanece estável. O esquema 8 adiciona rotina, treinos, hábitos e preferências de backup. Migrações mantêm os módulos anteriores. A camada de persistência confere a versão lida antes de salvar para sinalizar alterações concorrentes. A restauração valida todo o JSON antes de pedir confirmação. A demonstração mantém seus registros em memória durante a sessão.

O armazenamento do navegador e os backups JSON não são criptografados pelo aplicativo. A privacidade visual mascara valores monetários apresentados nas páginas. Campos de edição, arquivos e dados locais continuam contendo valores. Use um perfil de navegador de confiança. As exportações CSV sanitizam células interpretáveis como fórmulas.

O service worker pré-carrega arquivos locais com URLs relativas ao escopo do GitHub Pages. A troca de versão remove somente caches antigos da aplicação. Atualizações aguardam o botão **Atualizar aplicativo** quando há um worker ativo. A instalação offline exige um primeiro acesso online.

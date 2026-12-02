# Universidade e Concurso

- O backup no esquema 7 mantém as coleções anteriores e adiciona registros acadêmicos. A data única de prova da Universidade gera uma avaliação. Notas e faltas antigas sem unidade continuam em **Registros anteriores**. Disciplinas legadas só ganham um semestre após seleção pelo usuário.
- O Painel acadêmico é o padrão da migração. A personalização permite restaurar o painel anterior e habilitar cartões profissionais, financeiros e pessoais. Filtros da agenda na página inicial valem para a sessão atual.
- A grade aplica o intervalo comum entre vigência do horário e datas do semestre. Exceções são vinculadas à data original. Conflitos são sinalizados para ajuste manual.
- Médias aritmética e ponderada normalizam cada nota para a escala de zero a dez. A soma de pontos usa os valores lançados. A fórmula de prova final combina a média regular com a nota normalizada pelo percentual configurado. Avaliações sem nota ficam de fora da média parcial. Simulações são temporárias.
- A frequência usa uma unidade por disciplina. Aulas não registradas e canceladas ficam fora do cálculo. A projeção assume presença integral na carga restante. O tratamento de justificativas é configurável.
- O plano de estudos usa a próxima avaliação relevante por conteúdo e sinaliza os itens que excedem a capacidade disponível. Sessões planejadas não contam como estudo realizado.
- O ciclo adaptativo usa pesos, revisões pendentes, conteúdos restantes e acertos quando há pelo menos 20 questões registradas na matéria. O histórico acadêmico é um registro pessoal e pode ser exportado em CSV.

- No edital verticalizado, use uma linha sem recuo para tópicos e linhas indentadas para seus subtópicos. Quando um tópico tem filhos, apenas os filhos entram no progresso. A consolidação exige três revisões e pelo menos 80% em uma amostra de 20 questões do conteúdo.

### Recuperação de registros

No cadastro de um semestre anterior, preencha ambas as datas. A data de encerramento deve ser igual ou posterior à de início. Backups anteriores ao esquema 7 podem trazer um identificador de semestre sem registro correspondente. A importação conserva o identificador no campo `legacySemesterId` da disciplina e permite selecionar o semestre correto depois. A primeira leitura não sobrescreve o arquivo de origem.

Se o carregamento indicar um registro inválido em uma versão mais recente, mantenha a cópia original. Use uma cópia de um backup válido para recuperação somente após confirmar seu conteúdo. Caso os dados existam apenas no armazenamento local, copie a entrada `minha-central-v2` (ou a legada `painel-estudos-v1`) pelo painel de armazenamento do navegador para um arquivo privado antes de qualquer restauração. O aplicativo mantém a entrada original e impede gravações comuns enquanto não puder validá-la.

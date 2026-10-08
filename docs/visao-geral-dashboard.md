# Visão geral do PMOCSYS

## Escopo da tela

A tela **Visão geral** é o painel operacional para desktop ou dispositivos menores. No desktop, usa a navegação lateral compartilhada com as demais telas. O conteúdo apresenta:

- o banner do hospital com título, filtro de período e foto, seguido do horário e da ação para atualizar;
- uma faixa com os quatro estados das O.S.;
- o painel **Progresso das equipes**, com serviços concluídos, atribuídos e percentual de progresso.

Os quatro estados das O.S. aparecem uma única vez nessa faixa; a tela não repete os mesmos dados em outro painel. Ações rápidas, Execução do mês e Próximos vencimentos não fazem parte dela.

## Equipes

O painel operacional exibe exatamente quatro equipes: Equipe 1, Equipe 2, Equipe 3 e Equipe 4. Cada linha apresenta:

- nome da equipe;
- O.S. concluídas;
- O.S. atribuídas no período;
- percentual de execução;
- barra de progresso colorida.

O endpoint `GET /dashboard/summary` filtra as quatro equipes oficiais. A meta soma serviços da agenda preventiva e O.S. não canceladas atribuídas à equipe no período selecionado; realizadas soma as concluídas. As O.S. também são contabilizadas separadamente na faixa de indicadores. A API da VPS foi atualizada em 08/10/2026 para incluir O.S. no progresso por equipe.

## Faixa de indicadores das O.S.

Uma faixa apresenta quatro indicadores:

- O.S. pendentes;
- O.S. atrasadas;
- O.S. em andamento;
- O.S. concluídas.

## Importação de solicitação por IA

Na criação de uma nova solicitação, a importação por imagem ou print pode ser feita pelo botão **Importar com IA** ou com `Ctrl+V` na área de importação. A IA extrai somente os campos necessários ao atendimento:

- número da solicitação;
- data;
- tipo de serviço;
- órgão solicitante;
- solicitante;
- telefone;
- e-mail;
- local de execução;
- descrição do serviço.

Os demais dados administrativos não fazem parte da leitura automática.

## Checklists oficiais

Os nomes exibidos no aplicativo devem permanecer exatamente assim:

1. Limpeza de filtros
2. Limpeza de dutos fancoil
3. Manutenção preventiva completa
4. Manutenção corretiva
5. Movimentação
6. Controle de pressão de salas
7. QAI — Qualidade do Ar Interior
8. Exaustão
9. Cortina de ar

Pressão e qualidade do ar possuem rotas e checklists próprios no aplicativo. A
cortina de ar segue o fluxo de O.S. especializada e aparece nos relatórios e na
tabela de preços.

## Responsividade

No desktop, o menu lateral fica fixo. Em larguras de até 1100px, o menu vira um cabeçalho expansível; em telas pequenas, os indicadores ficam em duas colunas e a foto permanece no banner em tamanho reduzido. A tela de Equipamentos distribui as colunas no desktop e mostra os dados de cada máquina em cartões no celular, sem rolagem horizontal.

Esta documentação descreve o layout da Visão geral em `dashboard.html`. A VPS usa a mesma regra de resumo por equipe descrita acima.

Este documento descreve apenas o comportamento do sistema. O ETP, o Termo de Referência, os contratos e as regras do processo licitatório permanecem fora do escopo de alteração.
## Revisão de 08/10/2026

O banner reúne título, filtro de período e foto; horário e ação de atualização ficam logo abaixo. O painel de equipes mostra O.S. concluídas, atribuídas e percentual de progresso.

# Visão geral do PMOCSYS

## Escopo da tela

A tela **Visão geral** é o painel operacional para exibição em TV ou desktop. Ela apresenta somente:

- o cabeçalho horizontal do PMOCSYS;
- o banner operacional com filtros de período e imagem de ar-condicionado;
- o painel **Máquinas realizadas por equipe**;
- o painel **Situação das O.S.**.

Não fazem parte desta tela os blocos Ações rápidas, Execução do mês ou Próximos vencimentos.

## Equipes

O painel operacional exibe exatamente quatro equipes: Equipe 1, Equipe 2, Equipe 3 e Equipe 4. Cada linha apresenta:

- nome da equipe;
- máquinas realizadas;
- meta do período;
- percentual de execução;
- barra de progresso colorida.

O endpoint `GET /dashboard/summary` filtra as equipes oficiais antes de entregar os dados ao navegador. Referências históricas de outros fluxos operacionais não devem ser usadas para alimentar este painel.

## Situação das O.S.

O painel apresenta quatro indicadores:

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

Em viewport de TV/desktop grande, o dashboard usa uma grade de duas colunas, mantém as quatro equipes na mesma tela e bloqueia a rolagem vertical do documento. Em larguras menores, a grade passa para uma coluna e preserva a leitura dos cartões.

Este documento descreve apenas o comportamento do sistema. O ETP, o Termo de Referência, os contratos e as regras do processo licitatório permanecem fora do escopo de alteração.

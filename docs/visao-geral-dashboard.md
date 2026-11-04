# Visão geral do PMOCSYS

## Escopo da tela

A tela **Visão geral** é o painel operacional para desktop ou dispositivos menores. No desktop, usa a navegação lateral compartilhada com as demais telas. O conteúdo apresenta:

- o banner do hospital com título, indicação de todas as atribuições e foto, seguido do horário e da ação para atualizar;
- uma faixa com os totais de serviços atribuídos, concluídos, em execução e atrasados;
- o painel **Serviços por equipe**, com os quatro indicadores, barra de progresso e percentual.

Os quatro estados das O.S. aparecem uma única vez nessa faixa; a tela não repete os mesmos dados em outro painel. Ações rápidas, Execução do mês e Próximos vencimentos não fazem parte dela.

## Equipes

O painel operacional exibe exatamente quatro equipes: Equipe 1, Equipe 2, Equipe 3 e Equipe 4. Cada linha apresenta:

- nome da equipe;
- serviços concluídos;
- total de serviços atribuídos, sem filtro de período;
- serviços em execução e atrasados;
- percentual de execução (concluídos / atribuídos);
- barra de progresso colorida.

O endpoint `GET /dashboard/summary` filtra as quatro equipes oficiais. A meta soma todos os serviços da agenda preventiva e O.S. não canceladas atribuídas à equipe, independentemente da data; realizadas soma as respectivas conclusões. Pendências preventivas por chuva ou capacidade ficam fora da meta. O campo `totals` soma os indicadores das equipes exibidas e alimenta a faixa superior. O campo legado `os` mantém seu contrato para outros consumidores.

Em execução inclui os estados `in_progress` e, na agenda preventiva, `partially_completed`. Atrasados são serviços abertos cuja data agendada é anterior ao dia atual em `America/Sao_Paulo`; serviços sem data agendada não são classificados como atrasados. Um serviço em execução também pode estar atrasado. Atribuídos inclui as conclusões; os quatro números não são categorias exclusivas.

## Faixa de indicadores das O.S.

Uma faixa apresenta quatro indicadores, sem filtro de período:

- Atribuídos;
- Concluídos;
- Em execução;
- Atrasados.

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

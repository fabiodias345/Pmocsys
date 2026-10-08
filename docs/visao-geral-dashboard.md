# Visão geral do PMOCSYS

## Escopo da tela

A tela **Visão geral** é o painel operacional para desktop ou dispositivos menores. No desktop, usa a navegação lateral compartilhada com as demais telas. O conteúdo apresenta:

- o banner operacional com filtro de período e foto de um ambiente hospitalar;
- uma faixa com os quatro estados das O.S.;
- o painel **Máquinas realizadas por equipe**.

Os quatro estados das O.S. aparecem uma única vez nessa faixa; a tela não repete os mesmos dados em outro painel. Ações rápidas, Execução do mês e Próximos vencimentos não fazem parte dela.

## Equipes

O painel operacional exibe exatamente quatro equipes: Equipe 1, Equipe 2, Equipe 3 e Equipe 4. Cada linha apresenta:

- nome da equipe;
- máquinas realizadas;
- meta do período;
- percentual de execução;
- barra de progresso colorida.

O endpoint `GET /dashboard/summary` filtra as equipes oficiais antes de entregar os dados ao navegador. Referências históricas de outros fluxos operacionais não devem ser usadas para alimentar este painel.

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

No desktop, o menu lateral fica fixo e a Visão geral é compactada para caber na altura da tela. Em larguras de até 1100px, o menu vira um cabeçalho expansível; em telas pequenas, os indicadores ficam em duas colunas e a foto decorativa é ocultada. A tela de Equipamentos distribui as colunas no desktop e mostra os dados de cada máquina em cartões no celular, sem rolagem horizontal.

A revisão mais recente da navegação e da tela de Equipamentos está somente no ambiente local (`http://localhost:4173`). A VPS permanece sem essa revisão até autorização para publicar.

Esta documentação descreve o layout atual no ambiente local (`http://localhost:4173/dashboard.html`). O [VPS](https://pmoc.vps11788.panel.icontainer.site/dashboard.html) ainda apresenta o layout anterior em 29/09/2026; a publicação permanece pendente.

Este documento descreve apenas o comportamento do sistema. O ETP, o Termo de Referência, os contratos e as regras do processo licitatório permanecem fora do escopo de alteração.
## Revisão local de 07/10/2026

A Visão geral foi compactada para caber em uma tela no desktop. Em telas pequenas, a foto decorativa fica oculta para preservar espaço para indicadores e equipes. A revisão mais recente do menu e da tabela de equipamentos é local; ainda não foi publicada na VPS.

# Preços dos checklists no Financeiro

## Objetivo

Corrigir a tela Financeiro, que pode exibir uma tabela sem linhas, e permitir cadastrar o valor unitário de cada tipo de checklist/serviço. Os preços serão preenchidos pelo usuário; nenhum valor fictício será apresentado como preço válido.

## Proposta aprovada

- Exibir sempre os dez tipos faturáveis já reconhecidos pela API: limpeza de filtros, higienização, preventiva de evaporadora/condensadora, corretiva, dutos, exaustão, pressão, qualidade do ar, cortina de ar e movimentação.
- Mostrar uma tabela editável com serviço, valor unitário, empresa responsável e status. Valores ainda não definidos aparecem em branco com indicação “Definir valor”.
- Salvar cada serviço individualmente. A API deve aceitar a gravação mesmo quando ainda não existir um registro de preço para aquele serviço e empresa.
- Não tratar os registros demonstrativos de R$ 1,00 como preços reais; permitir substituí-los sem alterar valores já registrados em ordens concluídas ou fechamentos históricos.
- Manter o fechamento mensal abaixo da tabela de preços, com hierarquia visual secundária e comportamento responsivo.
- Mostrar estados de carregamento, erro e ausência de dados de forma explícita; a lista de serviços continua visível se a consulta retornar zero preços.

## Fora de escopo

- Preço por pergunta individual do checklist, importação/exportação de planilha e cálculo de fechamento mensal.
- Alterar os valores de serviços já concluídos, contratos ou relatórios históricos.

## Critérios de aceite

1. Os dez serviços aparecem mesmo sem registros de preço cadastrados.
2. O usuário consegue definir e salvar um preço por serviço sem valor fictício pré-preenchido.
3. A página mostra o preço persistido após recarregar e informa falhas de gravação.
4. O fechamento mensal continua disponível abaixo da tabela e não encobre nem substitui os controles de preço.

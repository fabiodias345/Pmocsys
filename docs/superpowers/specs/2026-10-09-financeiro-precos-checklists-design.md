# Preços dos checklists no Financeiro

## Objetivo

Corrigir a tela Financeiro, que pode exibir uma tabela sem linhas, e permitir cadastrar o valor unitário de cada tipo de checklist/serviço. Os preços serão preenchidos pelo usuário; nenhum valor fictício será apresentado como preço válido.

## Proposta aprovada

- Manter a gestão de preços dentro de Financeiro, acessível por “Gerenciar valores”, que abre um painel lateral responsivo. O painel começa fechado para manter o fechamento mensal como foco da página.
- Exibir sempre os dez tipos faturáveis já reconhecidos pela API: limpeza de filtros, higienização, preventiva de evaporadora/condensadora, corretiva, dutos, exaustão, pressão, qualidade do ar, cortina de ar e movimentação.
- Mostrar uma tabela editável com checklist, valor unitário e status. A contratada aparece como referência no cabeçalho, preenchida automaticamente pelo Nome fantasia salvo em Documentos; não há campo de empresa repetido em cada checklist.
- Se o Nome fantasia estiver ausente, orientar o administrador a completar o cadastro em Documentos. Financeiro não deve criar um nome divergente.
- Valores ainda não definidos aparecem em branco com indicação “Definir valor”. Salvar cada serviço individualmente; a API aceita a gravação mesmo quando ainda não existir um registro de preço.
- Não tratar os registros demonstrativos de R$ 1,00 como preços reais; permitir substituí-los sem alterar valores já registrados em ordens concluídas ou fechamentos históricos.
- Mostrar estados de carregamento, erro e ausência de dados de forma explícita; a lista de serviços continua visível se a consulta retornar zero preços.

## Fora de escopo

- Preço por pergunta individual do checklist, importação/exportação de planilha e cálculo de fechamento mensal.
- Alterar os valores de serviços já concluídos, contratos ou relatórios históricos.

## Critérios de aceite

1. Os dez serviços aparecem mesmo sem registros de preço cadastrados.
2. O usuário consegue definir e salvar um preço por serviço sem valor fictício pré-preenchido.
3. A página mostra o preço persistido após recarregar e informa falhas de gravação.
4. Financeiro exibe a contratada usando o Nome fantasia cadastrado em Documentos, sem edição duplicada por checklist.
5. O painel de preços abre sob demanda, permite editar os dez checklists e informa falhas de gravação.
6. O fechamento mensal permanece visível na página principal sem a tabela de preços ocupando espaço continuamente.

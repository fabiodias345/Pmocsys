# Fluxo comum de execução no aplicativo

Todos os serviços executados pelo aplicativo usam o mesmo fluxo operacional. O
tipo de serviço altera somente as perguntas do checklist.

## Identificação da máquina

Na rota do técnico, cada cartão exibe os dois identificadores:

- Patrimônio/FUEL;
- QR Code.

Quando o QR Code não estiver cadastrado, o cartão informa **QR Code: não
cadastrado**. A leitura do QR Code continua validando se a máquina pertence à
rota do dia antes da abertura do checklist.

## Evidências comuns

Antes das perguntas específicas do serviço, o técnico registra:

1. foto inicial do equipamento (foto do filtro sujo na limpeza de filtros);
2. data e hora de início, preenchidas automaticamente;
3. localização GPS inicial;
4. EPIs utilizados e eventual trabalho acima de dois metros ou com risco de
   queda;
5. observações.

No encerramento, o aplicativo registra:

- respostas de todos os campos obrigatórios do checklist do serviço;
- fotos exigidas pelo checklist;
- responsável do setor, chapa e assinatura, ou justificativa de ausência/recusa;
- data e hora de término;
- GPS e demais evidências enviadas para a API.

## Tipos atendidos

Os campos da seção **Itens do checklist** são carregados da definição ativa da
API conforme o tipo do serviço. Assim, filtros, preventivas e O.S. especializadas
compartilham a identificação e as evidências, mas mantêm suas próprias perguntas
técnicas.

Os tipos de O.S. disponíveis na rota são corretiva, duto, exaustão, cortina de
ar, pressão, qualidade do ar e movimentação. Para exaustão e cortina de ar, a
rota pode reutilizar o checklist de manutenção corretiva quando não houver uma
definição específica.

Para qualidade do ar, o aplicativo pode gerar um link seguro para o laboratório
a partir da ordem. O laudo laboratorial não é recebido pelo APK nesta fase.
A periodicidade de QAI é quadrimestral para áreas críticas, semestral para áreas
semicríticas e não obrigatória para áreas não críticas ou administrativas. Essa
regra orienta a abertura da O.S.; o motor da agenda ainda não cria QAI sozinho.

## Regra vigente para ordens de serviço

O Admin deve escolher a equipe responsável antes de salvar qualquer O.S., sem
equipe pré-selecionada. A regra vale para corretivas, dutos e demais tipos.

- A equipe escolhida é gravada na O.S. e enviada ao APK.
- O tipo do serviço permanece separado da equipe e define o checklist aberto.
- No automático, filtros HU vão para a Equipe 1, preventivas para a Equipe 2 e corretivas para a Equipe 3. Após concluir filtros e preventivas do mês, Equipes 1 e 2 também apoiam corretivas; no manual, o administrador escolhe a atividade de cada equipe.
- O.S. concluída sai da fila operacional, mas permanece no histórico para
  Relatórios e PMOC.
- O patrimônio/FUEL é lido somente como identificador numérico da linha
  Patrimônio ou FUEL, preservando zeros à esquerda.

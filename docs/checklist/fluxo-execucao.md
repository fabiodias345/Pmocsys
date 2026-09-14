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

## Checklists específicos

Os campos da seção **Itens do checklist** são carregados da definição ativa da
API conforme o tipo do serviço. Assim, filtros, preventivas e corretivas
compartilham a identificação e as evidências, mas mantêm suas próprias
perguntas técnicas.
## Regra vigente para ordens de serviÃ§o

O Admin deve escolher a equipe responsÃ¡vel antes de salvar qualquer O.S., sem
equipe prÃ©-selecionada. A regra vale para corretivas, dutos e demais tipos.

- A equipe escolhida Ã© gravada na O.S. e enviada ao APK.
- O tipo do serviÃ§o permanece separado da equipe e define o checklist aberto.
- Corretiva nÃ£o Ã© mais enviada automaticamente para a Equipe 3.
- O.S. concluÃ­da sai da fila operacional, mas permanece no histÃ³rico para
  RelatÃ³rios e PMOC.
- O patrimÃ´nio/FUEL Ã© lido somente como identificador numÃ©rico da linha
  PatrimÃ´nio ou FUEL, preservando zeros Ã  esquerda.

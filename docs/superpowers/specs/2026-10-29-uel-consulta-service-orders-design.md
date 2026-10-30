# Importação automatizada das solicitações da UEL

## Objetivo

Na página Ordens de Serviço, permitir que o administrador peça ao agente local deste computador para ler as solicitações direcionadas ao setor na UEL, criar uma ordem por solicitação e continuar até a lista terminar.

## Fluxo aprovado

1. O administrador abre o SistemasHU e navega até Consulta de Solicitação de Serviço.
2. No PMOCSYS, em Ordens de Serviço, clica em Solicitação automática e depois em Pronto.
3. O agente local preenche Situação = DIR. AO SETOR, Órgão Exec. = 80 / 040700 (atende HU e AEHU) e Serviço Sol. = AR CONDICIONADO, clica Filtrar e aguarda três minutos para a lista carregar.
4. O agente percorre cada linha uma única vez. Para cada solicitação, abre a consulta/detalhe, captura a tela e retorna ao PMOCSYS.
5. O PMOCSYS envia a captura à IA do servidor. Só o código 223 com o nome CONSERTO DE CONDICIONADOR DE AR pode seguir para importação. Tipos diferentes ficam numa lista de exceções no resultado do lote, com número, ano, tipo, solicitante e telefone para o administrador contatar o setor e pedir o cancelamento da solicitação incorreta. O agente não cancela solicitações na UEL.
6. O sistema verifica duplicidade por estabelecimento, número e ano. Se a solicitação já existe, não salva outra vez.
7. O sistema salva a ordem usando as regras específicas desta importação: corretiva HU → equipe 03; AEHU → equipe 04. O órgão na solicitação determina HU ou AEHU. Se os dados obrigatórios não forem confiáveis ou a equipe correspondente não existir, o agente pausa e pede intervenção do administrador.
8. O agente retorna ao SistemasHU, fecha o detalhe e processa a próxima solicitação. Ao terminar, informa quantas foram salvas, ignoradas como duplicadas, rejeitadas por tipo diferente de 223 ou pausadas por erro.

## Limites

- Mudanças de produto somente em Ordens de Serviço e no agente local que essa tela aciona.
- O agente não faz login, não navega até a consulta e não altera dados na UEL. O administrador autentica-se e deixa a consulta aberta.
- A IA existente continua lendo o print; a chave da IA permanece no servidor PMOCSYS, nunca no agente local.
- Não importar quando o código não for 223 ou quando o nome não confirmar CONSERTO DE CONDICIONADOR DE AR. Listar tipos diferentes para ação manual do administrador; pausar se código e nome divergirem. Nunca cancelar na UEL automaticamente.
- Não salvar quando número/ano, equipamento ou descrição necessária estiver ausente/incerta. Não inventar valores.
- Tratar erros de janela, carregamento, captura, rede, interpretação e salvamento sem avançar silenciosamente para a próxima solicitação.
- O processo precisa poder ser interrompido pelo administrador e ser reiniciado sem criar duplicatas.
- Não alterar o roteamento das ordens cadastradas manualmente nem outras áreas do PMOCSYS.

## Riscos técnicos para validar no teste local

- O SistemasHU usa Oracle Forms; a tela, tamanho, escala e posição da janela podem afetar controles visuais.
- O tempo real da consulta pode passar de três minutos; o agente deve aguardar um limite configurado e confirmar que a lista carregou antes de operar.
- Confirmar Situação = DIR. AO SETOR, Órgão Exec. = 80 / 040700 e Serviço Sol. = AR CONDICIONADO antes de filtrar. A coluna da grade pode mostrar um rótulo de situação diferente; não usá-la para reclassificar o filtro.
- Confirmar o Tipo = 223 dentro de cada detalhe; a descrição conter "ar condicionado" não substitui essa validação.
- O agente local usa coordenadas calibradas para a janela maximizada em 100% de escala. Recalibrar antes de usar em outra resolução ou computador. A IA confirma os filtros e a lista antes de abrir solicitações.
- A criação das ordens existentes exige equipamento cadastrado, preço ativo, tipo, prioridade, quantidade e situação inicial. Valores devem seguir as regras do formulário atual; dados ausentes precisam pausar para correção.
- As equipes 03 e 04 devem ser confirmadas por identificação e estabelecimento no PMOCSYS, sem assumir IDs de banco fixos.

## Critério de conclusão

O botão aciona o agente local; com a consulta aberta, o agente aplica os filtros, aguarda e valida a lista, lê cada solicitação uma vez, importa somente Tipo 223 com nome correspondente, lista os outros tipos para contato/cancelamento manual pelo administrador, salva novas solicitações válidas com a equipe correta, registra o resultado e permite interromper/reiniciar o lote. O teste deve demonstrar sucesso, duplicidade, rejeição por tipo, dado incompleto e falha da janela sem afetar os cadastros manuais.

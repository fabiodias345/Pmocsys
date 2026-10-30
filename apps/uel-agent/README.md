# Agente local UEL

Este agente lê a consulta do SistemasHU aberta pelo administrador. Ele só aplica filtros, abre detalhes e captura imagens. Ele não altera nem cancela solicitações na UEL.

## Primeiro uso neste computador

1. Execute `iniciar-agente.bat` e mantenha a janela aberta.
2. Deixe o SistemasHU maximizado em Consulta de Solicitação de Serviço.
3. Abra Ordens de Serviço no PMOCSYS e use **Solicitação automática**.
4. Para testar uma solicitação, informe número e ano e escolha **Testar uma solicitação**.
5. Para testar a navegação, escolha **Testar até 3 solicitações**; o sistema para após três itens.
6. Use **Processar lista completa** só quando quiser importar todos os resultados da consulta.

Se o Windows não ativar o SistemasHU, clique na janela dele durante os primeiros 30 segundos após iniciar o teste. O agente espera a ativação para continuar.

O filtro principal é Ano `2026`, Situação `DIR. AO SETOR`, Órgão Exec. `80 / 040700` e Serviço Sol. `AR CONDICIONADO`. A IA deve confirmar o ano na busca antes de abrir qualquer SS. Anos diferentes de 2026 são recusados.

O agente exige uma janela de pelo menos 1020 x 690 pixels e usa as coordenadas do layout validado em 30/10/2026. Antes de usar em outra escala de exibição ou computador, calibre e valide as coordenadas em uma consulta de teste.

As capturas dos detalhes vão ao endpoint existente de leitura por IA do PMOCSYS. A chave de IA fica no servidor. O importador só aceita Tipo `223`; outros tipos aparecem numa lista local para o administrador contatar o setor e solicitar o cancelamento manual.

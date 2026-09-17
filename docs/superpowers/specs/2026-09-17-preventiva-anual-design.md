# Preventiva anual

## Regra do ciclo

Cada equipamento possui um ciclo anual consolidado, com uma unica linha no
relatorio e duas etapas internas: evaporadora e condensadora. Filtros e O.S.
corretivas nao participam desta regra.

Na primeira implantacao, toda condensadora cadastrada entra no ciclo,
independentemente do historico antigo. Depois da primeira conclusao, a
condensadora volta a vencer 365 dias apos a sua conclusao real. O admin pode
antecipar a etapa, mas precisa informar uma justificativa. A condensadora e
considerada aplicavel por padrao.

Quando a condensadora nao estiver devida, o ciclo pode ser concluido somente
com a evaporadora. Quando estiver devida, a evaporadora pode ser enviada antes
e o ciclo permanece parcialmente concluido ate a condensadora ser finalizada.

## Clima e reagendamento

Chuva bloqueia somente a lavagem da condensadora. A evaporadora continua
executavel. A etapa externa fica `pending_weather`, com o motivo e a data da
verificacao, e deve ser reagendada no proximo dia seguro. Se o servico de clima
estiver indisponivel, a condensadora tambem fica pendente como `clima nao
verificado`; o sistema nunca deve concluir essa etapa por falta de resposta da
API.

As duas etapas podem ocorrer em datas e horarios diferentes, mas continuam
vinculadas ao mesmo ciclo e nao podem gerar duas linhas cobraveis.

## Checklists e evidencias

`hygienization` contem somente a evaporadora: fotos antes/depois,
desmontagem, lavagem quimica, dreno/bandeja, antibactericida/antifungo, ruido
ou vibracao e medicoes de tensao, corrente, retorno e insuflamento.

`condenser_cleaning` contem somente a condensadora: fotos antes/depois,
desmontagem, lavagem, verificacao de normalidade de ruido/vibracao e
vazamento, verificacao eletrica, isolamento, metragem trocada, tensao,
corrente e PSI. As perguntas de ruido/vibracao e vazamento sao positivas:
"equipamento sem ...?"; portanto, `Sim` significa normal e `Nao` abre o
registro da anormalidade. Tensao, corrente e PSI sao obrigatorios quando esta
etapa fizer parte do ciclo. Campo nao aplicavel deve ser enviado
explicitamente com justificativa.

A assinatura do responsavel, nome, chapa e status da assinatura pertencem ao
encerramento final do ciclo. O envio intermediario da evaporadora nao exige
assinatura. GPS, tecnico, FUEL, QR Code, local e horarios permanecem obrigatorios
na ficha.

## Estados

O ciclo usa `planned`, `in_progress`, `partially_completed`, `pending_weather`,
`completed` e `cancelled`. A conclusao geral exige evaporadora concluida e,
quando devida, condensadora concluida. O relatorio mostra os estados e datas
das duas etapas, justificativas, clima, assinatura e medicoes sem duplicar o
equipamento.

## Protecoes

O banco relaciona cada agenda ao ciclo e permite no maximo uma agenda por etapa
do ciclo. A geracao da agenda deve ser idempotente; filtros e corretivas
continuam usando seus proprios ciclos e validacoes.

## Navegacao no APK

Preventiva e higienizacao nao sao servicos diferentes. `hygienization` e a
etapa da evaporadora dentro da preventiva; `condenser_cleaning` e a etapa da
condensadora. A tela de checklists nao deve exibir uma lista combinada que
duplique os equipamentos.

Ao tocar em `PREVENTIVA`, o APK abre uma tela intermediaria com dois botoes:

- `EVAPORADORA`: lista somente as ordens da etapa de higienizacao e abre o
  checklist da evaporadora;
- `CONDENSADORA`: lista somente as ordens da etapa de limpeza da condensadora
  e abre o checklist proprio da condensadora.

As duas ordens continuam vinculadas ao mesmo `preventiveCycleId`, mas cada uma
possui checklist, respostas, fotos, medicoes, status e data proprios.

Na primeira implantacao, quando a condensadora for devida, as duas etapas
devem aparecer para o mesmo equipamento. A preventiva fica `partially_completed`
quando somente uma etapa foi concluida e so fica `completed` quando a
evaporadora e a condensadora estiverem concluidas.

Depois da conclusao da condensadora, ela so volta a aparecer 365 dias apos a
sua conclusao real. A evaporadora continua obedecendo sua periodicidade
propria. Quando a condensadora nao estiver devida, a etapa da evaporadora pode
encerrar o ciclo aplicavel sem criar uma segunda execucao da condensadora.

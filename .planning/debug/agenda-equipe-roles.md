---
status: resolved
trigger: "[$gsd-debugger](C:\\Users\\fadid\\.agents\\skills\\gsd\\agents\\debugger\\SKILL.md) usa para achar este bug com certeza"
created: 2026-10-08T00:00:00-03:00
updated: 2026-10-08T00:00:00-03:00
---

## Current Focus
hypothesis: Confirmado: o papel persistido general contradiz os papéis que os algoritmos de agenda e roteamento exigem.
test: Consulta SQL read-only no PostgreSQL local e rastreamento estático dos dois caminhos de execução.
expecting: Confirmar role general para equipes DEMO e ausência de general nos grupos elegíveis HU.
next_action: Informar a causa confirmada e os arquivos envolvidos; não corrigir sem pedido.

## Symptoms
expected: Equipe HU 1 recebe filtros, HU 2 preventivas/higienizações, HU 3 corretivas; equipe AEHU recebe sua atuação geral.
actual: A geração não aplica a distribuição operacional configurada.
errors: Nenhum erro informado.
reproduction: Gerar agenda automática e observar a distribuição por equipe.
started: Incerto.

## Eliminated
- hypothesis: A causa era apenas cache ou interface desatualizada.
  evidence: A consulta do banco local encontrou os quatro registros DEMO com role=general; a interface apenas exibe essa propriedade e a distribuição ocorre no backend.
  timestamp: 2026-10-08

## Evidence
- timestamp: 2026-10-08
  checked: apps/api/src/scheduler.js e apps/api/src/planner.js
  found: A geração automática filtra equipes HU por role filter/hygienization/corrective; general só é atribuído à equipe geral fora do HU. planner também usa role para elegibilidade.
  implication: Com as três equipes HU como general, filtros/preventivas/corretivas automáticas não são distribuídos conforme a regra.
- timestamp: 2026-10-08
  checked: PostgreSQL local (SELECT somente leitura em teams + establishments)
  found: DEMO - HU Equipe 1, 2 e 3, e DEMO - AEHU Equipe 1, todas com role=general.
  implication: A configuração efetiva local comprova o desvio observado.
- timestamp: 2026-10-08
  checked: scripts/seed-demo-data.sql
  found: As equipes DEMO são gravadas como general; ON CONFLICT atualiza role para EXCLUDED.role.
  implication: Ao reaplicar o seed, ele restaura o papel incorreto mesmo que os registros sejam corrigidos manualmente.
- timestamp: 2026-10-08
  checked: apps/api/src/service-order-routing.js
  found: Roteamento de O.S. filtra times pelas roles definidas na tabela ROUTING; general não é elegível para as roles HU específicas (corrective, hygienization ou filter).
  implication: O papel errado afeta também atribuição de O.S., além da agenda preventiva.

## Resolution
root_cause: Seed local atribui e reaplica role=general a todas as equipes DEMO. Agenda e roteador usam role para decidir elegibilidade; assim as equipes HU ficam fora das filas esperadas. Confirmado por leitura do código e consulta somente leitura ao banco local.
fix: O seed passou a persistir os papéis filter, hygienization e corrective nas equipes HU; a agenda e o roteamento automático seguem esses papéis.
verification: Migração aplicada ao banco local e containers locais reconstruídos; nenhum teste automatizado executado.
files_changed: [scripts/seed-demo-data.sql, apps/api/src/scheduler.js, apps/api/src/service-order-routing.js]

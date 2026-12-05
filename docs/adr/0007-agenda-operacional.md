# ADR 0007: Separação do planejamento preventivo e das ordens de serviço

- Status: aceito
- Data: 2026-09-03
- Atualizado: 2026-12-05 (referências e escopo documental)
- Substitui parcialmente: [ADR 0006](0006-planejamento-operacional.md)

## Contexto

O planejamento preventivo recorrente e as ordens de serviço operacionais têm ciclos de
vida e regras diferentes. A agenda precisa gerar tarefas sem perder o histórico de execução
ou misturar solicitações especializadas com a programação preventiva.

## Decisão

As preventivas planejadas são persistidas em `agenda_services`; solicitações e serviços
operacionais são representados em `service_orders`. A geração da agenda é explícita e
idempotente para evitar duplicação. A execução concluída mantém histórico.

A distribuição, capacidade, periodicidades, dias não úteis e exceções operacionais ficam
na documentação canônica da [Agenda Operacional](../regras-agenda-operacional.md), e não
neste registro de arquitetura.

## Consequências

Os fluxos podem evoluir separadamente, mantendo vínculos com equipamento, estabelecimento,
equipe e evidências quando aplicável. Alterações na arquitetura de persistência ou na
fronteira entre os dois domínios devem ser registradas em novo ADR. Ajustes de rotina e
parâmetros operacionais atualizam a documentação da agenda e o PRD.

## Estado atual

O sistema também roteia ordens especializadas, incluindo corretivas, dutos, exaustão,
cortina de ar, pressão, qualidade do ar e movimentação. As regras vigentes e limites de
homologação estão em [regras da agenda](../regras-agenda-operacional.md), [estado atual](../estado-atual.md)
e [PRD](../../prd.md). Preços e resumos financeiros não equivalem a faturamento completo.

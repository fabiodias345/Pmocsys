# ADR 0004: Modelo inicial do domínio

- Status: aceito (decisão fundacional; escopo inicial evoluído)
- Data: 2026-09-01

## Contexto

O sistema precisava de um núcleo relacional capaz de representar manutenção de
equipamentos e preservar histórico e responsabilidade.

## Decisão

O primeiro modelo foi organizado em torno de empresa, cliente, unidade, equipamento,
plano de manutenção e ordem de serviço. Usuários, evidências e eventos de auditoria fazem
parte do domínio para apoiar autorização e rastreabilidade. IDs são gerados pelo
PostgreSQL; estados controlados no banco usam restrições explícitas.

## Consequências

O modelo e as regras evoluem por migrações versionadas. Esta decisão registra a fundação
inicial, não uma especificação completa do esquema atual nem uma afirmação de que os
endpoints ainda não existem.

## Estado atual

O sistema hoje inclui domínios e fluxos adicionais, como agenda, equipes, execução offline,
qualidade do ar e fechamento mensal. Consulte [estado atual](../estado-atual.md), [PRD](../../prd.md)
e `database/migrations` para o escopo vigente.

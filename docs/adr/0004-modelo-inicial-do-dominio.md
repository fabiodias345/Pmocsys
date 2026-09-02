# ADR 0004: modelo inicial do domínio

- Status: aceito
- Data: 2026-09-01

## Decisão

O núcleo inicial será organizado por empresa, cliente, unidade, equipamento, plano de
manutenção e ordem de serviço. Usuários, evidências e eventos de auditoria acompanham o
núcleo para preservar responsabilidade e rastreabilidade desde a primeira migração.

Integrações, autenticação completa e regras específicas de execução permanecem fora desta
fase. A migração usa identificadores inteiros gerados pelo PostgreSQL e estados controlados
por `CHECK` constraints.

## Consequências

O domínio já suporta o cadastro e o ciclo de vida básico de uma ordem de serviço, mas ainda
não oferece endpoints HTTP. As próximas fases devem validar permissões, transições de estado
e regras operacionais na API.

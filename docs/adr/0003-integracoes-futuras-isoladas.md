# ADR 0003: Integrações externas isoladas

- Status: parcialmente substituído
- Data: 2026-09-01

## Contexto

Integrações com provedores externos podem introduzir credenciais, indisponibilidade,
custos e mudanças fora do controle do sistema.

## Decisão

Integrações externas devem ficar atrás de módulos e contratos explícitos, com configuração
por ambiente. A indisponibilidade de um provedor não deve substituir as regras
determinísticas do domínio.

Recursos de IA devem produzir sugestões para revisão humana. Não aprovam evidências, não
liberam faturamento e não decidem substituições de equipamentos.

## Consequências

Integrações devem prever limites, tratamento de falhas e proteção de credenciais. Chamadas
externas e dados sensíveis devem ser tratados de forma controlada. Testes de contrato devem
cobrir o comportamento esperado quando o provedor falha.

## Estado atual

A restrição original de manter IA e clima apenas no futuro foi superada: há leitura
assistida de solicitações e integração de clima no sistema. E-mail institucional e push
também dependem de provedores externos. O princípio de isolamento e revisão humana para IA
continua válido; ver [estado atual](../estado-atual.md) e [PRD](../../prd.md) para limites
e pendências. Mudanças de provedor ou de política devem gerar novo ADR quando alterarem a
arquitetura.

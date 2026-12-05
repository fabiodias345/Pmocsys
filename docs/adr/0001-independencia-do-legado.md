# ADR 0001: Independência do sistema legado

- Status: aceito
- Data: 2026-09-01

## Contexto

O sistema anterior usava Google Apps Script. O novo produto precisava evoluir e ser
implantado sem depender do ciclo de execução desse sistema.

## Decisão

O PMOCSYS terá código, repositório e ciclo de implantação próprios. O Apps Script legado
não será runtime nem dependência de build do PMOCSYS.

## Consequências

Dados ou processos do legado só podem ser migrados por fluxos explícitos, com mapeamento e
validação. O legado pode continuar sendo consultado como referência de negócio; isso não o
torna dependência de execução.

## Estado atual

Esta decisão continua válida. A API, a interface web, o aplicativo Flutter e o PostgreSQL
fazem parte do projeto independente.

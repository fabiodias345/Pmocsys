# ADR 0001: Independência do sistema legado

- Status: aceito
- Data: 2026-09-01

## Decisão

O PMOCSYS será um projeto novo, com repositório, contratos e ciclo de deploy próprios. O
Apps Script antigo não será importado como runtime nem como dependência de build.

## Motivo

Separar os ciclos reduz risco operacional, permite testes reais e cria uma fronteira clara
para uma migração futura e auditável.

## Consequências

Será necessário mapear e validar dados antes de qualquer migração. Integrações futuras terão
adaptadores explícitos e testes de contrato.

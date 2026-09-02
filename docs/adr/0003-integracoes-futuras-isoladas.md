# ADR 0003: Integrações futuras isoladas

- Status: aceito
- Data: 2026-09-01

## Decisão

IA, dados climáticos e Meta/WhatsApp ficam reservados como módulos e contratos futuros.
Nenhuma credencial, chamada externa ou automação dessas áreas entra na Fase 0.

## Motivo

Evitar dependências prematuras e manter a fundação determinística, testável e segura.

## Consequências

Quando priorizadas, as integrações deverão ter configuração por ambiente, limites, logs
redigidos, testes de contrato e estratégia de indisponibilidade.

# PMOCSYS — Projeto

> Estado em 06/09/2026: consultar o [PRD](../prd.md). As fases abaixo registram
> a evolução original; a Fase 0 já foi superada pelos módulos operacionais.

## Objetivo

Construir um sistema confiável para planejar, executar, comprovar e acompanhar rotinas de
PMOC, com rastreabilidade operacional e capacidade de evolução para múltiplas empresas.

## Contexto

O sistema antigo em Apps Script permanece independente. O PMOCSYS terá domínio, banco,
deploy e ciclo de vida próprios. Qualquer aproveitamento futuro deverá passar por contrato,
limpeza e validação; não haverá acoplamento direto ao legado.

## Escopo inicial

- cadastro de clientes, unidades, equipamentos e responsáveis;
- planos e periodicidades de manutenção;
- ordens de serviço e evidências;
- relatórios e saídas com contrato testável;
- trilha de auditoria e permissões.

## Fase 0 — fundação

Entrega a árvore do repositório, documentação, ADRs, execução local Linux/Docker,
PostgreSQL reservado para evolução e backend mínimo com health check testado. A saída desta
fase é uma base executável e revisável, não um produto funcional.

## Roadmap posterior

1. domínio e migrações iniciais;
2. API de cadastros e autenticação;
3. interface operacional;
4. ordens de serviço, evidências e relatórios;
5. integração Meta/WhatsApp, sob configuração explícita;
6. serviços de IA e clima, isolados por contratos e feature flags;
7. migração assistida de dados do legado.

## Requisitos não funcionais

- deploy reproduzível em Linux;
- PostgreSQL com migrações versionadas;
- logs sem segredos e tratamento consistente de erros;
- testes unitários, de integração e de saída conforme o risco;
- nenhum arquivo novo ou editado acima de 350 linhas.

## Critérios de pronto

Uma alteração só é pronta quando possui documentação necessária, testes pertinentes, revisão
de segurança básica e evidência do comando executado. Toda saída gerada deve ter fixture ou
asserção de contrato quando representar informação para usuário ou integração.

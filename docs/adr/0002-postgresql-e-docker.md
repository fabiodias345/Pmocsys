# ADR 0002: PostgreSQL e Docker como base local

- Status: aceito
- Data: 2026-09-01

## Contexto

O desenvolvimento precisa de um banco reproduzível em Windows e Linux e de migrações
controladas por versão.

## Decisão

PostgreSQL é o banco relacional do sistema. Docker Compose é o caminho documentado para
executar o banco no ambiente local.

## Consequências

O esquema evolui por migrações versionadas em `database/migrations`. Credenciais ficam em
configuração local e não devem ser versionadas. Backup, restauração e operação de produção
precisam seguir documentação própria; este ADR não define esses procedimentos.

## Estado atual

Esta decisão continua válida. O Compose local fornece PostgreSQL, enquanto a implantação
em produção é documentada em [deploy na VPS](../deploy-vps-git.md).

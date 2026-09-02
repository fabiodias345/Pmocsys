# ADR 0002: PostgreSQL e Docker como base local

- Status: aceito
- Data: 2026-09-01

## Decisão

PostgreSQL é o banco alvo. Docker Compose fornece o ambiente local reproduzível, com volume
nomeado e variáveis sem credenciais versionadas.

## Motivo

O mesmo modelo pode ser executado no desenvolvimento Windows e em servidores Linux, sem
transformar o ambiente local em uma configuração exclusiva de uma máquina.

## Consequências

Migrações serão versionadas em `database/migrations`. O backup, restauração e observabilidade
serão documentados antes do primeiro uso produtivo.

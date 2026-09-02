# PMOCSYS

Sistema profissional para gestão de PMOC, independente do sistema legado em Apps Script.

## Fase 0

Esta fase estabelece a base do produto: repositório, documentação, decisões arquiteturais,
ambiente Docker com PostgreSQL e um backend mínimo verificável. Não há migração, IA, clima,
Meta ou WhatsApp implementados nesta etapa.

## Princípios

- código e documentação em português quando isso melhorar o contexto operacional;
- serviços desacoplados e executáveis em Linux;
- PostgreSQL como banco de dados alvo;
- testes obrigatórios para regras, backend e saídas geradas;
- evolução incremental, com arquivos pequenos e revisão por pull request;
- o legado é referência de negócio, nunca dependência de execução.

## Estrutura

```text
PMOCSYS/
├── apps/
│   ├── api/                 # API HTTP e testes do backend
│   └── web/                 # reservado para a interface web
├── packages/
│   └── shared/              # contratos e tipos compartilhados
├── database/
│   └── migrations/          # migrações PostgreSQL versionadas
├── docs/
│   ├── adr/                 # decisões arquiteturais
│   └── operations/          # execução, backup e suporte
├── infra/
│   └── docker/              # artefatos de infraestrutura
├── tests/
│   └── outputs/             # fixtures e contratos de saídas
├── MAIN/
│   └── PROJECT.md           # visão, escopo e roadmap
├── docker-compose.yml
└── package.json
```

## Execução local

Requisitos: Docker Desktop e Node.js 20+.

```powershell
npm test
docker compose up -d postgres
npm run api
```

O endpoint de verificação fica em `http://localhost:3000/health`.

## Fluxo de contribuição

1. criar uma branch curta a partir da branch principal;
2. registrar mudanças de arquitetura em `docs/adr/` quando aplicável;
3. adicionar testes junto da alteração;
4. abrir pull request com escopo, evidências e impacto de migração;
5. somente integrar após revisão e checks verdes.

## Fora do escopo da Fase 0

Não implementar ainda integração com Meta/WhatsApp, previsão climática, IA, autenticação
completa, emissão de PMOC, migração de dados do Apps Script ou telas de negócio.

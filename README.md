# PMOCSYS

Sistema de gestão de climatização/PMOC hospitalar, independente do legado Apps Script.

## Documentação

- [PRD atualizado](prd.md): requisitos, funcionalidades e pendências.
- [Visão do projeto](MAIN/PROJECT.md): objetivos e arquitetura.
- [Resumo operacional](resumo.md): acompanhamento.
- [Decisões arquiteturais](docs/adr/): histórico.
- [Regras da agenda](docs/regras-agenda-operacional.md): planejamento e equipes.

## Estado atual

Interface web e API para autenticação, frota HU/HE, contratada, agenda preventiva,
equipes, usuários administrativos, ordens e preços de serviços. Agenda com reserva
mensal, modos diários, bloqueios de calendário, redistribuição e clima informativo.
Leitura assistida por IA depende de configuração e homologação externa.

APK, evidências obrigatórias, emissão de PMOC e faturamento completo permanecem pendentes.
O PRD registra limites de implementação/homologação; a Fase 0 já foi superada.

## Estrutura

- `apps/api`: API HTTP Node.js e testes.
- `apps/web`: HTML/CSS/JavaScript e servidor estático.
- `packages/shared`: regras de domínio e calendário.
- `database/migrations`: migrações PostgreSQL.
- `docs`: ADRs, contratos e fontes da frota.
- `scripts`: importação da frota.

## Execução local

Requisitos: Node.js 20+ e Docker Desktop para o banco local.

```powershell
npm install
docker compose up -d postgres
$env:PORT = '3003'
npm run api
```

Em outro terminal:

```powershell
npm run web
```

Web: `http://localhost:4173`. Health: `http://localhost:3003/health`.
A API usa 3000 sem `PORT`, mas as telas atuais apontam para 3003.

### Confirma??o de e-mail administrativo

O cadastro de administradores exige endere?o institucional com dom?nio exato `@uel.br`.
O usu?rio ? criado inativo e recebe um link de confirma??o v?lido por 24 horas; somente
ap?s a confirma??o o login ? liberado. A migra??o `019_confirmacao_email.sql` deve ser
aplicada antes de iniciar a API.

Para envio real, configure `RESEND_API_KEY`, `EMAIL_FROM` e `API_URL`. Sem `RESEND_API_KEY`,
o ambiente local imprime o link no terminal e o devolve na tela de administradores para teste.
O Compose expõe PostgreSQL em 5434 por padrão. A API aceita `DATABASE_URL`;
sem essa variável usa a configuração local padrão de `apps/api/src/db.js`.
Migrações precisam ser aplicadas separadamente: Compose não cria o domínio automaticamente.
Há duas migrações com prefixo `016`; identificar arquivos pelo nome completo.

## Verificação e contribuição

`npm test` executa os testes existentes. Para mudanças pontuais, usar
`node --test <arquivos afetados>` e smoke HTTP quando pertinente.
Preservar arquitetura, permissões, separação por empresa e histórico concluído.
Atualizar PRD e ADRs junto de mudanças de requisitos; não versionar segredos.

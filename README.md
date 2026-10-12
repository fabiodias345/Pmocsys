# PMOCSYS

Sistema de gestão de climatização/PMOC hospitalar, independente do legado Apps Script.

## Documentação

- [PRD atualizado](prd.md): requisitos, funcionalidades e pendências.
- [Visão do projeto](MAIN/PROJECT.md): objetivos e arquitetura.
- [Resumo operacional](resumo.md): acompanhamento.
- [Sistema visual](DESIGN.md): identidade, navegação e componentes web.
- [Visão geral do dashboard](docs/visao-geral-dashboard.md): composição e comportamento da tela inicial.
- [Decisões arquiteturais](docs/adr/): histórico.
- [Regras da agenda](docs/regras-agenda-operacional.md): planejamento e equipes.
- [Estado atual](docs/estado-atual.md): entregas, pendências e verificações.

## Estado atual (10/10/2026)

Interface web e API para autenticação, frota HU/AEHU, contratada, agenda preventiva,
equipes, usuários administrativos, ordens e preços de serviços. A agenda possui
reserva mensal, modos diários, bloqueios de calendário, redistribuição e clima
informativo. As O.S. aceitam corretiva, duto, exaustão, cortina de ar, pressão,
qualidade do ar e movimentação, com equipe escolhida manualmente pelo administrador.
O escopo administrativo separa o `admin_technical` no HU, o `admin_financial` no
AEHU e mantém o `admin` com visão da empresa inteira.
Leitura assistida por IA depende de configuração e homologação externa.

A interface web local usa navegação lateral responsiva nas telas administrativas.
A Visão geral mantém o banner com foto do hospital, mostra os quatro estados das O.S.
em uma única faixa e apresenta a execução das equipes sem repetir o painel de O.S.
O VPS está em [pmoc.vps11788.panel.icontainer.site](https://pmoc.vps11788.panel.icontainer.site/dashboard.html);
em 29/09/2026, ele ainda exibe o layout anterior. A atualização visual do VPS está pendente.

O APK executa checklists dinâmicos, fotos, GPS, assinatura quando aplicável,
leitura e digitação de QR Code e sincronização idempotente. As campanhas de qualidade
do ar usam locais cadastrados por unidade e uma Equipe 5 temporária; o QR da sala é
opcional, único por empresa e acompanha a rota offline. Ao confirmar o código, o APK
abre a coleta correspondente e preenche o campo QRCODE/Sala. Locais antigos sem QR
continuam acessíveis pela lista. A migração `072_room_evaluation_room_qr_code.sql`
cria a coluna e o índice de unicidade. Emissão de PMOC e faturamento completo
permanecem pendentes; a homologação do QR em aparelho real ainda é necessária.

Para fixar a placa em vidro fumê, valide um protótipo no local: reflexos e contraste
podem afetar a leitura; mantenha uma margem clara livre ao redor do QR. O código
identifica a sala e não concede acesso público a laudos.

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
npm run api
```

Em outro terminal:

```powershell
npm run web
```

Web: `http://localhost:4173`. Health: `http://localhost:3003/health`.
A API usa 3003 por padrão, mesma porta configurada nas telas web.
Dashboard local: `http://localhost:4173/dashboard.html`.

### Confirmação de e-mail administrativo

O cadastro de administradores exige endereço institucional com domínio exato `@uel.br`.
O usuário é criado inativo e recebe um link de confirmação válido por 24 horas; somente
após a confirmação o login é liberado. A migração `019_confirmacao_email.sql` deve ser
aplicada antes de iniciar a API.

Para envio real, configure `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`,
`GMAIL_TOKEN_ENCRYPTION_KEY` e `API_URL`. O administrador autoriza a conta institucional
na tela Administradores; o token de renovação é armazenado criptografado.
O Compose expõe PostgreSQL em 5434 por padrão. A API aceita `DATABASE_URL`;
sem essa variável usa a configuração local padrão de `apps/api/src/db.js`.
Migrações precisam ser aplicadas separadamente: Compose não cria o domínio automaticamente.
Há duas migrações com prefixo `016`; identificar arquivos pelo nome completo.
No fluxo de deploy do Compose, `scripts/apply-qai-campaign-migration.js` aplica as
migrações específicas `069`, `071` e `072` antes de iniciar a API.

## Verificação e contribuição

`npm test` executa os testes existentes e a verificação de linguagem
(`npm run check:ptbr`). Para mudanças pontuais, usar
`node --test <arquivos afetados>` e smoke HTTP quando pertinente.
Preservar arquitetura, permissões, separação por empresa e histórico concluído.
Atualizar PRD e ADRs junto de mudanças de requisitos; não versionar segredos.

## Regra de linguagem (pt-BR)

Todo texto voltado ao usuário — telas, mensagens, placeholders, alertas, README e
PRD — deve estar em português do Brasil com acentuação correta e codificação UTF-8.

- Usar acentos de verdade: `não`, `técnico`, `possível`, `máximo`, `identificação`.
- Não usar transliterações sem acento (`Nao`, `possivel`, `tecnico`) nem mojibake
  (interrogações no lugar de letras acentuadas — palavras como “Nao” e “possivel”
  com ponto de interrogação no lugar dos acentos).
- Identificadores de código e nomes de arquivos permanecem em inglês (convenção
  existente); apenas o texto exibido ao usuário segue esta regra.
- `npm run check:ptbr` detecta mojibake; rodar antes de publicar alterações.
## Dados locais de demonstração

Veja [dados fictícios de teste local](docs/dados-demo-local.md), incluindo o seed idempotente das dez O.S. de demonstração.

## Notificações do APK

Cadastre o aplicativo Android `com.example.pmoc_app` no Firebase e coloque o arquivo
`google-services.json` em `apps/pmoc_app/android/app/`. No `.env` do servidor, defina
`FIREBASE_SERVICE_ACCOUNT_JSON_B64` com o JSON da conta de serviço codificado em Base64.
O Compose aplica a migração `074_task_push_notifications` antes de iniciar a API.

Para gerar um APK que receba notificações, compile `apps/pmoc_app` com as opções públicas
do aplicativo Firebase: `flutter build apk --release --dart-define=PMOC_FIREBASE_PROJECT_ID=...`
`--dart-define=PMOC_FIREBASE_APP_ID=... --dart-define=PMOC_FIREBASE_API_KEY=...`
`--dart-define=PMOC_FIREBASE_SENDER_ID=...`. Sem essas opções, o APK continua funcional,
mas o push fica desativado.

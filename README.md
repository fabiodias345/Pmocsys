# PMOCSYS

Sistema independente para gestão de manutenção de climatização e do Plano de Manutenção, Operação e Controle (PMOC) do HU e do AEHU. O repositório reúne API, interface web, banco PostgreSQL e aplicativo Flutter para execução em campo. A presença de uma função no código não significa que ela foi homologada ou implantada em produção.

## Visão do produto

- **Web administrativa:** dashboard, frota, estabelecimentos, empresas e contratos, equipes e técnicos, agenda, ordens de serviço, relatórios, PMOC, preços e pagamentos, avaliações de salas, documentos e administração de usuários.
- **API:** autenticação e autorização por empresa, perfil e estabelecimento; regras de frota, equipes, agenda e ordens; relatórios, integração de e-mail, leitura assistida de solicitações, evidências de robô, qualidade do ar, fechamento mensal e notificações push.
- **Aplicativo Flutter:** login de técnicos, rota diária, checklists por serviço, QR, fotos, GPS, assinatura quando aplicável e sincronização com a API, inclusive com fila offline.
- **Dados:** PostgreSQL com migrações versionadas. O sistema não usa o Apps Script legado como runtime ou dependência.

## Funcionalidades implementadas

### Administração e operação

- Frota e unidades segregadas entre HU e AEHU, com identificação patrimonial, setor, dados técnicos, criticidade e QR de equipamento.
- Dois perfis administrativos. O Administrador HU (`admin`) opera HU e AEHU. O Administrador AEHU (`admin_financial`) usa conta própria e opera só o AEHU. A API verifica o estabelecimento da conta e do registro. Os dois perfis administrativos entram apenas na web. Técnicos de campo entram apenas no APK com o login da equipe.
- Cadastro de empresa contratada, contrato, local de execução, equipes, composição, técnicos, auxiliares, papéis e certificações.
- Agenda preventiva com periodicidade por serviço e criticidade, geração diária, capacidade, filtros, dias não úteis, modos por equipe, redistribuição e indicadores de ordens pendentes e concluídas. Clima é informativo e ajuda a identificar restrições para trabalho externo.
- Ordens de serviço para corretiva, filtros e preventivas, dutos, exaustão, cortina de ar, pressão, qualidade do ar e movimentação. O tipo determina o checklist; a administração pode indicar a equipe.
- Dashboard, relatórios de manutenção, preços por serviço, resumos financeiros e dossiê mensal de PMOC. A implementação de preço ou resumo não equivale a liquidação financeira nem a faturamento completo.
- Leitura assistida por IA de solicitações para revisão humana, condicionada à configuração do provedor.
- Cadastro administrativo restrito a e-mail institucional `@uel.br`, com conta inativa até confirmação. O envio usa Gmail API com OAuth autorizado pelo administrador.

### Execução pelo aplicativo

- Login, rota do dia e checklists dinâmicos conforme o serviço, com validação de campos e registro de evidências.
- Leitura de QR do equipamento e, nas avaliações de qualidade do ar, QR opcional da sala, inclusive na rota armazenada para uso offline. Salas sem QR continuam disponíveis pela lista.
- Fotos, GPS, identificação do responsável e assinatura quando aplicável. Serviços com robô têm envio próprio de fotos e vídeo; a ordem não é concluída até as evidências exigidas serem recebidas.
- Armazenamento local de rota, rascunhos e evidências, fila offline particionada por técnico e sincronização idempotente.
- Notificações push de tarefas quando Firebase estiver configurado. Os cartões Máquinas e Relatórios da tela inicial informam que essas consultas ainda não estão disponíveis no aplicativo.

### Regras de operação importantes

- Preventiva: filtros a cada 30 dias; higienização a cada 90 dias para criticidade alta, 180 para média e 365 para baixa ou ausente. A limpeza anual da condensadora é etapa externa separada; chuva não deve bloquear atividades internas.
- Qualidade do ar: orientação documental quadrimestral em áreas críticas e semestral em semicríticas; não obrigatória em áreas não críticas ou administrativas. O cálculo periódico automático ainda não está implementado.
- O QR da sala identifica a sala e não concede acesso público a laudos.
- Serviços concluídos e respectivos registros devem preservar o histórico. Seeds de demonstração não devem ser executados em produção.

## Estrutura do repositório

| Caminho | Conteúdo |
| --- | --- |
| `apps/api` | Servidor HTTP Node.js, módulos de domínio e testes |
| `apps/web` | Interface administrativa HTML, CSS e JavaScript |
| `apps/pmoc_app` | Aplicativo Flutter para Android e iOS |
| `packages/shared` | Regras compartilhadas, calendário e domínio |
| `database/migrations` | Migrações PostgreSQL |
| `scripts` | Seeds, importação, verificações e suporte a migrações |
| `infra` | Proxy e unidades de deploy automático |
| `docs` | Estado atual, regras operacionais, ADRs, checklists, deploy e fontes |
| `prd.md`, `resumo.md`, `DESIGN.md`, `MAIN/PROJECT.md` | Requisitos, acompanhamento, sistema visual e visão do projeto |

## Requisitos

- Node.js 20 ou superior e npm.
- Docker Desktop com Docker Compose para executar PostgreSQL e serviços locais.
- Flutter e Android SDK para compilar ou executar o aplicativo.

## Execução local

Crie `.env` a partir de `.env.example` e configure as variáveis obrigatórias, incluindo senha PostgreSQL e segredo JWT. Não versione `.env` nem credenciais.

```powershell
npm install
docker compose up -d postgres
npm run api
```

Em outro terminal:

```powershell
npm run web
```

- Interface: <http://localhost:4173/dashboard.html>
- API: <http://localhost:3003>
- Health check: <http://localhost:3003/health>
- PostgreSQL local: porta `5434` por padrão.

As migrações são versionadas e não são todas executadas automaticamente no início local. Aplique as necessárias ao fluxo antes de usar; o inicializador do Compose aplica as migrações específicas de campanhas QAI `069`, `071` e `072`. Para uma lista de detalhes e limites operacionais, consulte [estado atual](docs/estado-atual.md) e [PRD](prd.md).

### Aplicativo Flutter

Para iniciar o app conectado à API local, a partir de `apps/pmoc_app`:

```powershell
flutter pub get
flutter run -d chrome --dart-define=PMOC_REMOTE_AUTH=true --dart-define=PMOC_API_URL=http://localhost:3003
```

O técnico precisa estar cadastrado e associado a uma equipe. Para gerar APK com push, cadastre o app Android no Firebase, configure `google-services.json` localmente e forneça os valores públicos do Firebase por `--dart-define`; configure a conta de serviço do servidor em `FIREBASE_SERVICE_ACCOUNT_JSON_B64`. Consulte [README do aplicativo](apps/pmoc_app/README.md) para os fluxos detalhados.

## Configurações de integrações

- **E-mail institucional:** configure `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_TOKEN_ENCRYPTION_KEY` e a URL pública em `API_URL`. Um administrador conecta a conta pela tela Administradores. Veja [configuração do Gmail](docs/gmail-oauth.md).
- **Leitura assistida por IA:** requer credencial e modelo compatíveis do provedor (`DEEPSEEK_API_KEY` e `DEEPSEEK_VISION_MODEL`, conforme configuração atual). O resultado é uma sugestão para revisão administrativa.
- **Qualidade do ar:** a ordem pode gerar link seguro para coleta laboratorial; o recebimento e validação do laudo laboratorial seguem pendentes.
- **Assinatura externa:** variáveis `ASSINAFY_*` são opcionais para integração de assinatura. A emissão final assinada do PMOC ainda requer homologação.
- **Firebase:** necessário para notificações push; sem as configurações, o app permanece utilizável sem push.

## Dados de demonstração

Seeds e escopos de ambiente estão descritos em [dados fictícios para demonstração](docs/dados-demo-local.md). As dez O.S. `DEMO-OS-*` são específicas do banco local; os registros `TESTE-HU-OS-*` documentados na VPS pertencem ao ambiente de demonstração. Não execute seeds de demonstração em produção.

## Deploy

O deploy documentado usa Docker Compose na VPS e atualização de `origin/master` por timer systemd. O fluxo reconstrói API e interface preservando PostgreSQL e volumes persistentes. Consulte [deploy na VPS](docs/deploy-vps-git.md). Configuração documentada não garante que o código local esteja implantado: verifique o estado do ambiente antes de assumir equivalência.

## Documentação do projeto

- [PRD](prd.md): escopo, requisitos e limitações.
- [Estado atual](docs/estado-atual.md): entregas, pendências e diferenças entre local e VPS.
- [Resumo operacional](resumo.md): acompanhamento resumido.
- [Visão do projeto](MAIN/PROJECT.md) e [visão geral para apresentação](docs/visao-geral-para-apresentacao.md).
- [Dashboard](docs/visao-geral-dashboard.md) e [sistema visual](DESIGN.md).
- [Regras da agenda](docs/regras-agenda-operacional.md) e [checklists](docs/checklist/).
- [ADRs](docs/adr/README.md): decisões de arquitetura, índice e convenções de manutenção.
- [Contratos e ETP](docs/contratos/README.md): documentos de referência, não especificação do estado implementado.
- [Planos e especificações](docs/superpowers/): trabalho planejado ou registrado por fase; a presença do documento não atesta implementação.

## Verificação

O conjunto de verificações existente pode ser executado com `npm test`. Para uma mudança pontual, rode somente o teste relacionado e, quando houver alteração de texto, `npm run check:ptbr`. O texto da interface e da documentação deve estar em português do Brasil, codificado em UTF-8.

## Limites conhecidos

- QR de sala, modo offline, permissões por perfil e fluxos completos precisam de homologação em aparelhos e ambientes reais.
- Recebimento de laudo laboratorial, emissão final de PMOC assinado e faturamento completo ainda estão pendentes ou incompletos.
- Cálculo automático da periodicidade de qualidade do ar não foi implementado.
- Integrações, backups, observabilidade e recuperação de produção precisam de validação operacional própria.
- A interface local pode estar à frente da VPS. Consulte [estado atual](docs/estado-atual.md) antes de publicar ou descrever a versão implantada.

# PMOC App

Aplicativo Flutter para execução e auditoria de serviços PMOC.

## Fluxo implementado (Fase 1 + conexão com a API)

- Login do técnico (`/app/login`) com login e senha do cadastro.
- Rota do dia (`/app/route`): ordens da equipe com máquina, setor, criticidade
  e checklists do dicionário (campos dinâmicos: sim/não, texto, número e foto).
- Execução com evidências: checklist preenchido + foto do equipamento.
- Sincronização (`/app/sync`): registra a conclusão no ledger PMOC
  (`pmoc_records`) com cadeia de hash SHA-256.
- Identificação da equipe: foto do técnico é enviada ao cadastro
  (`/app/profile-photo`) e o estado do cadastro é consultado em
  `/app/profile-status`.
- Sessão persistida no aparelho (token + técnico + equipe); Bloquear exige biometria ou PIN do aparelho para reabrir offline.

O APK lê e confere o QR Code da máquina antes de abrir o checklist. O checklist
exige GPS e assinatura do responsável quando aplicáveis. Em serviços de dutos com robô,
as fotos e o vídeo são enviados depois do checklist pela URL de evidências;
sem esses arquivos, a sincronização fica pendente e não conclui a ordem.

Ordens de pressão, qualidade do ar, exaustão, cortina de ar e movimentação também
entram na rota do técnico. A qualidade do ar possui ação para gerar um link seguro
de coleta laboratorial; o aplicativo não recebe nem valida o laudo nesta fase.

Nas avaliações de qualidade do ar, locais com QR cadastrado exigem a leitura ou
digitação do código antes de abrir o checklist. O código precisa corresponder a uma
sala atribuída à equipe na rota do dia; o campo QRCODE/Sala é preenchido com o código
confirmado. Salas sem placa permanecem disponíveis pela lista. O QR da sala também é
incluído na rota armazenada no aparelho, permitindo conferir a sala offline. Uma
versão nova do APK precisa ser compilada e instalada para receber este fluxo.

## Execução offline

O app salva a rota, rascunhos, respostas e mídias no armazenamento local privado. Execuções finalizadas sem rede entram em uma fila particionada por técnico; o sincronizador reenvia ao recuperar conexão, e a API aceita uma chave de execução idempotente para evitar duplicatas. Pendências só saem da fila após confirmação do servidor. O fluxo precisa de homologação offline em aparelho real.

A compilação Android usa até 12 GB de heap e workers Gradle limitados em `android/gradle.properties`; a compilação paralela está desativada para reduzir o pico de memória do D8.

## Modo demonstração (opcional)

O aplicativo usa a API por padrão. Para abrir apenas a demonstração local, use
`--dart-define=PMOC_REMOTE_AUTH=false`.

## Autenticação na API local

```powershell
flutter run -d chrome --dart-define=PMOC_REMOTE_AUTH=true --dart-define=PMOC_API_URL=http://localhost:3003
```

O login exige um técnico cadastrado (`technicians` com `login`, `password_hash`
e vínculo de equipe em `team_compositions`).

## Tela inicial aprovada — 07/09/2026

A primeira tela contém somente os três cartões principais, com imagens locais,
texto e ícones nativos do Flutter, bordas coloridas e resposta ao toque:

| Acesso | Imagem | Comportamento atual |
| --- | --- | --- |
| Checklists | Técnico fazendo manutenção em um split | Abre os serviços programados |
| Máquinas | Condensadoras de ar-condicionado | Informa que a consulta ainda não está disponível no APK |
| Relatórios | Documentos, prancheta e gráficos | Informa que os relatórios ainda não estão disponíveis no APK |

O cabeçalho usa o nome e a equipe da sessão, com saída do aplicativo autenticado.
O indicador mostra `Demonstração` ou `Sessão ativa`; não representa uma verificação
de conectividade. A primeira tela não possui radar, contadores fixos ou barra de
navegação inferior. A navegação existente permanece nas telas internas.

Os cartões entram em sequência durante 650 ms e respondem ao toque com leve
redução de escala e brilho em 140 ms. A preferência de movimento reduzido do
sistema é respeitada. Fontes ampliadas e telas pequenas permitem rolagem vertical;
os três cartões não precisam caber simultaneamente nessas condições.

### Imagens preservadas no repositório

- [Checklists](assets/dashboard/checklists.png): manutenção de ar-condicionado split.
- [Máquinas](assets/dashboard/machines.png): condensadoras.
- [Relatórios](assets/dashboard/reports.png): papéis e gráficos.
- [Prévia visual aprovada](design/dashboard-reference.png).
- [Origem e prompts das imagens](design/dashboard-assets.md).

Os três PNGs em `assets/dashboard/` são incluídos pelo `pubspec.yaml` e funcionam
sem internet. A prévia em `design/` é referência de projeto e não entra no APK.
Preservar os originais ao criar versões futuras; não depender da pasta pessoal
de imagens geradas para compilar o aplicativo.

### Validação e APK de demonstração

Executar a partir de `apps/pmoc_app`:

```powershell
flutter analyze lib/features/dashboard lib/app/pmoc_app.dart
flutter test test/widget_test.dart
flutter build apk --debug --no-pub
adb install -r build/app/outputs/flutter-apk/app-debug.apk
```

Nesta entrega: análise sem problemas, cinco testes de widgets aprovados, APK
debug compilado e instalado no Android conectado. O usuário aprovou o visual no
celular. Os testes cobrem login, navegação para serviços e retorno, os três
cartões e acessibilidade com fonte ampliada/movimento reduzido. Isso não equivale
à homologação dos fluxos remotos de máquinas, relatórios ou sincronização.

O APK gerado fica em `build/app/outputs/flutter-apk/app-debug.apk`; `build/` não
é versionado. O modo demonstração usa os dados demonstrativos existentes e não
chama a API. O build de produção/autenticação remota continua dependendo dos
parâmetros descritos acima.

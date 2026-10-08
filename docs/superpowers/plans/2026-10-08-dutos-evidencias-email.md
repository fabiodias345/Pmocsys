# Dutos: conformidade e e-mail do robô — plano

**Objetivo:** Corrigir as perguntas de conformidade e entregar automaticamente à empresa o link de evidências do robô após a volta da conexão.

**Arquitetura:** A API mantém uma sessão por execução e registra o estado do e-mail. O APK guarda a execução offline, pede a sessão antes de sincronizar e mostra o link na ordem pendente.

**Arquivos:** `database/migrations/067_dutos_evidencias_email.sql`, `apps/api/src/robot-evidence.js`, `apps/api/src/gmail-email.js`, `apps/pmoc_app/lib/features/checklist/checklist_page.dart`, `apps/pmoc_app/lib/services/api_client.dart`, `apps/pmoc_app/lib/services/offline_sync_service.dart`, `apps/pmoc_app/lib/features/ordens_servico/services_page.dart`, `docs/checklist/dutos.md`, `docs/evidencias-robo-dutos.md`.

- [ ] Atualizar os dois rótulos no banco, preservando IDs, e normalizar os rótulos antigos de rotas offline no APK.
- [ ] Vincular a sessão do robô ao identificador estável da execução e reutilizá-la em tentativas de sincronização.
- [ ] Enviar o link pela conta Gmail da empresa para sua própria caixa, registrar o sucesso e tentar novamente após falha.
- [ ] Salvar URL e estado do e-mail na fila local, mostrar o link na ordem pendente e impedir rejeição definitiva por sessão ainda não criada.
- [ ] Atualizar a documentação do checklist e do fluxo de evidências.

**Verificação:** O usuário pediu que testes automatizados não sejam executados; conferir o diff e deixar a homologação em aparelho real pendente.

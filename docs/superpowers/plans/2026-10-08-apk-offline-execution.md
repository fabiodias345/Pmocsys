# Execução offline no APK — Plano de implementação

> **Para agentes:** implementar tarefa por tarefa usando `superpowers:executing-plans`.

**Objetivo:** Permitir baixar a rota online e concluir serviços offline com persistência local e sincronização confirmada.

**Arquitetura:** O Flutter manterá rota, rascunhos, fila e metadados em SQLite; fotos e assinaturas ficarão em arquivos privados. A API atual aceitará um identificador idempotente por execução, preservando clientes e fluxo online existentes.

**Tecnologias:** Flutter/Dart, SQLite, armazenamento privado Android, API Node.js e PostgreSQL.

**Especificação:** [2026-10-08-apk-offline-execution-design.md](../specs/2026-10-08-apk-offline-execution-design.md)

## Restrições globais

- Não executar testes automatizados sem pedido expresso do usuário.
- Não alterar o painel web nem exigir sincronização em segundo plano após o Android encerrar o app.
- Preservar o fluxo online e o endpoint autenticado `/app/sync`.
- Manter rota e registros offline isolados por técnico, equipe e data; não apagar pendências no logout.
- Só remover execução local após resposta confirmada `synced`.

## Foco de revisão

- Rota já baixada e app reiniciado sem rede: abrir o snapshot local.
- Alteração da rota online: substituir snapshot atomicamente sem perder rascunhos/fila.
- Mídia offline: fotos e assinaturas sobrevivem ao fechamento e são enviadas com a execução.
- Resposta perdida após gravação no servidor: retry idempotente sem criar duplicidade.
- Usuário diferente no aparelho: não ler nem sincronizar pendências de outro técnico.

---

### Tarefa 1: Persistência local, rota e mídias

**Arquivos:**
- Modificar `apps/pmoc_app/pubspec.yaml` para dependências SQLite e diretório privado.
- Criar `apps/pmoc_app/lib/services/offline_store.dart` para esquema/migrações e transações locais.
- Criar `apps/pmoc_app/lib/services/offline_media_store.dart` para gravar/remover arquivos privados.
- Modificar `apps/pmoc_app/lib/services/api_client.dart` para serialização estável de rota.

**Interfaces:** `OfflineStore` deve salvar/ler snapshot por `technicianId`, `teamId`, `date`; salvar/ler rascunhos e listar execuções pendentes. `OfflineMediaStore.save(bytes, executionId, mediaId)` retorna caminho persistido.

- [x] Criar tabelas para snapshots, rascunhos e outbox com chave de proprietário; inicializar versão/migrações.
- [x] Implementar substituição transacional do snapshot sem tocar em rascunhos/outbox.
- [x] Gravar mídia em diretório privado e persistir suas referências no rascunho.

### Tarefa 2: Tela Serviços e contador da fila

**Arquivos:**
- Modificar `apps/pmoc_app/lib/features/ordens_servico/services_page.dart`.
- Usar `apps/pmoc_app/lib/services/offline_store.dart`.

**Interfaces:** O carregamento usa rede quando disponível, salva snapshot por técnico/equipe/data e apresenta o snapshot local em falha; exibe sua data de atualização. A tela apresenta a quantidade de execuções locais ainda não confirmadas e estado por serviço.

- [x] Carregar snapshot local antes/independentemente da requisição de rede.
- [x] Atualizar snapshot somente após resposta online válida; falha não deve substituir dados salvos.
- [x] Atualizar contador após criar, sincronizar ou corrigir execução; queda apenas após confirmação `synced`.

### Tarefa 3: Rascunho durável do checklist

**Arquivos:**
- Modificar `apps/pmoc_app/lib/features/checklist/checklist_page.dart`.
- Usar `OfflineStore` e `OfflineMediaStore`.

**Interface:** Persistir e restaurar respostas, justificativas, EPIs, horários, GPS, responsável, fotos e assinatura associadas ao técnico e à execução.

- [x] Salvar alterações do checklist localmente durante o preenchimento e restaurá-las ao reabrir.
- [x] Salvar fotos/assinatura como arquivos privados e manter caminhos no rascunho.
- [x] Ao finalizar online, preservar envio atual; sem rede ou com falha, promover rascunho completo à outbox e permitir continuar para outro serviço.

### Tarefa 4: Fila e sincronização resiliente

**Arquivos:**
- Criar `apps/pmoc_app/lib/services/offline_sync_service.dart`.
- Modificar `apps/pmoc_app/lib/services/api_client.dart`.
- Integrar sincronizador ao ciclo de vida/autenticação do app.

**Interface:** Sincronizar somente registros do técnico autenticado; disparar ao retomar o app, detectar conexão e tentar periodicamente enquanto aberto. Estados locais: pendente, enviando, rejeitado e sincronizado.

- [x] Enviar execuções e referências/arquivos de mídia; manter dados em falha de rede.
- [x] Manter rejeições com motivo visível e permitir correção/reenvio.
- [x] Exigir sessão do proprietário antes de sincronizar; logout e troca de data não apagam dados.
- [x] Adiar criação de links de laboratório/sessões de robô até online; só confirmar a execução depois dos requisitos externos concluídos.

### Tarefa 5: Idempotência compatível na API

**Arquivos:**
- Modificar `apps/api/src/app-routes.js` no handler `/app/sync`.
- Criar migração PostgreSQL seguindo a convenção existente.
- Modificar `apps/pmoc_app/lib/services/api_client.dart` para enviar `clientExecutionId` estável.

**Interface:** O cliente envia a mesma chave UUID em todas as tentativas. A API registra a chave com o resultado da execução e, ao receber repetição, retorna sucesso equivalente sem inserir outro registro. Requisições antigas sem chave mantêm comportamento atual.

- [x] Persistir chave única e resultado no banco com escopo da empresa/técnico.
- [x] Verificar a chave antes da regra que rejeita serviço já concluído; repetição retorna confirmação existente.
- [x] Responder por item com estado `synced` ou rejeição e motivo, sem mudar o formato esperado por clientes antigos.

## Verificação manual após implementação

- Baixar rota, ativar modo avião, encerrar/reabrir o APK e abrir serviços/checklists.
- Preencher respostas, capturar fotos e assinatura, encerrar offline e conferir contador após reiniciar.
- Retomar internet e autenticar como o técnico proprietário; confirmar sincronização e contador zerado.
- Repetir envio com resposta anterior perdida e confirmar que não duplica; conferir que login online e painel continuam operando.

Não executar comandos de teste automatizado sem solicitação expressa do usuário.

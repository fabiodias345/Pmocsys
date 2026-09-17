# Task 4 — Integração na conclusão da checklist

Leia este arquivo primeiro; ele contém os requisitos exatos desta tarefa.

## Contexto

O armazenamento SQLite e `OfflineSyncService` já existem no APK. A
`ChecklistPage._completeChecklist` ainda chama `submission.api.syncServices`
diretamente e mostra falha quando não há conexão. Integre a fila sem perder o
payload existente.

## Entrega

Modificar `apps/pmoc_app/lib/features/checklist/checklist_page.dart` e
`apps/pmoc_app/lib/app/pmoc_app.dart`. Criar ou ajustar teste em
`apps/pmoc_app/test/offline_checklist_test.dart`.

Ao concluir, montar exatamente o payload atual, incluindo checklistAnswers,
photos, signature, gps, responsible e `robotEvidenceSessionCode`, então entregar
ao `OfflineSyncService.enqueueAndTry(payload, token)`. A execução deve ser
persistida antes de fechar/confirmar o fluxo. Em falha de rede, fechar a tela
somente depois do enqueue e mostrar “Salvo no aparelho — aguardando
sincronização”. Em sucesso remoto, manter a confirmação de sincronização atual.
O serviço deve ficar disponível no ciclo de vida do app sem instâncias
duplicadas; preservar o caminho de demonstração sem API.

## Teste

Seguir TDD: escrever teste para conclusão com API indisponível, observar falha,
implementar e rodar:

```powershell
flutter test test/offline_checklist_test.dart
flutter analyze lib/features/checklist/checklist_page.dart lib/app/pmoc_app.dart
```

Faça commit com `feat: salva conclusoes da checklist sem internet` e escreva
`.superpowers/sdd/2026-09-15-fila-offline-apk/task-4-report.md` com status,
commit, testes e preocupações.

Não altere API, storage ou tela de pendências nesta tarefa e não use subagentes.

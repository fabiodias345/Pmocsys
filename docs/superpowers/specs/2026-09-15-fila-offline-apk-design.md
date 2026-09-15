# Fila offline do APK

## Objetivo

Permitir que o técnico conclua uma ordem em área sem internet sem perder
checklist, fotos, assinatura, GPS ou demais evidências. A execução deve ser
enviada automaticamente quando a conexão/API voltar e nunca deve duplicar o
registro PMOC.

## Escopo

O recurso atende ao APK Flutter autenticado e ao endpoint `POST /app/sync`.
Não altera o conteúdo técnico das checklists nem libera faturamento sem
evidências obrigatórias.

## Persistência no aparelho

Será usado SQLite, pois os registros incluem listas, mapas, imagens em Base64 e
assinatura; `SharedPreferences` não é apropriado para esse volume ou para uma
fila auditável.

Cada item pendente terá:

- identificador UUID da execução, gerado pelo APK;
- identificação da ordem, equipamento, serviço, técnico e equipe;
- payload completo já usado por `/app/sync`, incluindo evidências;
- data de criação, quantidade de tentativas, último erro e estado;
- estado `pending`, `syncing` ou `failed`.

O item é gravado em transação antes de o APK indicar conclusão ao técnico. A
fila só remove o item quando a API confirmar o mesmo identificador de execução.

## Fluxo do técnico

1. Ao concluir a checklist, o APK persiste a execução localmente.
2. Se a API estiver disponível, a fila tenta enviar imediatamente.
3. Com sucesso, o item é removido e a tela informa a sincronização.
4. Sem conexão ou diante de falha transitória, o item continua salvo e a tela
   informa “Salvo no aparelho — aguardando sincronização”.
5. Ao abrir ou retomar o APK e ao recuperar conectividade, a fila tenta enviar
   todos os pendentes em ordem de criação.
6. O técnico poderá abrir as pendências e tocar em “Sincronizar agora”.

Falhas de validação da API permanecem visíveis como `failed`; não são apagadas
automaticamente e exigem correção/decisão antes de novo envio.

## API e idempotência

O APK enviará `executionId` em cada registro. A API armazenará esse valor no
registro de origem do ledger. Um novo POST com o mesmo `executionId` e o mesmo
vínculo ordem/equipe retornará sucesso sem criar novo PMOC nem rejeitar a ordem
já concluída.

Isso cobre a interrupção entre a confirmação da API e a resposta recebida pelo
aparelho: a fila pode reenviar sem gerar uma segunda execução ou uma mensagem
enganosa de ordem não encontrada.

## Componentes

- `OfflineQueueStorage`: schema SQLite e CRUD transacional da fila.
- `OfflineSyncService`: envia, classifica falhas, remove confirmados e conta
  pendências.
- `ConnectivityService`: observa conectividade e solicita nova sincronização.
- `PendingSyncPage`: lista pendências, erro e ação manual de reenvio.
- `ChecklistPage`: grava na fila e delega o envio ao serviço.
- `ApiClient` e `/app/sync`: transportam e reconhecem `executionId`.

## Erros e segurança

O payload local permanece associado à sessão autenticada que o criou. Ao
reabrir o aplicativo, o reenvio só ocorre com o mesmo técnico/equipe; mudança
de sessão deixa a pendência visível, mas não a envia por outra equipe.

Fotos, assinatura e outros anexos não são excluídos antes da confirmação da
API. Erros de rede são transitórios; erros 400/403/404 de regra são exibidos ao
técnico como pendências que exigem atenção.

## Testes de aceitação

1. Concluir checklist sem rede cria uma pendência persistida após fechar e
   reabrir o APK.
2. Retomar a rede envia a pendência e a remove somente após resposta de
   sucesso.
3. Reenviar o mesmo `executionId` retorna sucesso idempotente e não cria
   segundo registro PMOC.
4. Fotos, assinatura e checklist recebidos após reenvio são iguais aos que
   foram salvos localmente.
5. Uma pendência de outro técnico/equipe não é enviada pela sessão atual.

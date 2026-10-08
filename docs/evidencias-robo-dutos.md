# Evidências do robô — serviços de dutos

## Objetivo

Quando a limpeza mecânica com robô for registrada como realizada no checklist
de dutos, o APK cria uma sessão de evidências vinculada à ordem de serviço, ao
equipamento, à equipe e ao técnico autenticado. O técnico recebe um link para
enviar os arquivos originais gerados pelo robô.

## Fluxo no APK

1. O técnico abre uma ordem de dutos atribuída à sua equipe.
2. Preenche a foto inicial e os itens da checklist.
3. Ao marcar **Limpeza mecânica com robô realizada?** como **Sim**, o APK
   registra que a execução precisa de uma sessão de evidências.
4. Ao salvar o checklist, a API cria a sessão e envia o link à caixa Gmail da
   empresa. Sem internet, o APK enfileira a criação para quando a conexão voltar.
5. O link abre a página de envio dos arquivos do robô e também fica disponível
   na ordem pendente do APK.
6. A foto final é solicitada após a temperatura de saída, no fim da checklist,
   para que o técnico não precise voltar ao início do formulário.

A API só cria a sessão quando a ordem pertence à equipe do técnico autenticado.
Isso evita que um link seja criado para uma ordem de outra equipe.

## Persistência e relatório

O link é criado ao salvar a execução. Se o APK estiver sem conexão, a criação
fica na fila e ocorre quando a internet voltar. A API envia o link para a caixa
Gmail conectada à empresa; se o envio falhar, o APK mantém o link disponível na
ordem pendente para cópia. A ordem só conclui depois do recebimento dos arquivos
do robô.

A migração `database/migrations/043_evidencias_robo_dutos.sql` cria:

- `robot_evidence_sessions`: vínculo, código público controlado e status da
  sessão;
- `robot_evidence_files`: nome, tipo, tamanho, hash SHA-256 e data de cada
  arquivo.

No Docker Compose, os arquivos originais ficam no volume
`pmocsys_robot_evidence`, montado em `/data/robot-evidence` pela variável
`PMOC_EVIDENCE_DIR`. Fora do Compose, sem essa variável, o padrão é
`var/robot-evidence`.
O PDF do relatório mostra o status da sessão e links clicáveis para os arquivos
recebidos.

## Conclusão condicionada aos arquivos do robô

As fotos e o vídeo do robô não são enviados junto com o checklist. Eles são
enviados posteriormente pela URL da sessão. Por isso, quando o checklist é
sincronizado antes do recebimento desses arquivos, a ordem fica como
`partially_completed` e permanece pendente.

O técnico recebe a mensagem **Checklist salvo. Envie as fotos ou o vídeo do
robô pelo link e finalize novamente.**. Depois do envio de pelo menos um
arquivo, deve sincronizar novamente o checklist para concluir a ordem.

No módulo **Relatórios**, a ficha do serviço de duto exibe a URL de envio,
permite copiá-la e lista os arquivos recebidos. Assim, o link continua
disponível mesmo que o técnico tenha perdido a URL original.

## Execução local com Android por USB

Antes de abrir o APK, mantenha o PostgreSQL, a API e o servidor web em
execução. No aparelho físico, `localhost` precisa ser encaminhado pelo ADB:

```powershell
adb reverse tcp:3003 tcp:3003
adb reverse tcp:4173 tcp:4173
flutter run -d <ID_DO_APARELHO> --dart-define=PMOC_REMOTE_AUTH=true --dart-define=PMOC_API_URL=http://localhost:3003
```

Para aplicar a migração local:

```powershell
Get-Content -Raw .\database\migrations\044_execucao_pendente_robo.sql |
  docker compose exec -T postgres psql -U pmocsys -d pmocsys -f -
```

## Validação realizada em 15/09/2026

A criação da sessão foi testada com a ordem `4168`, equipamento `2859`, equipe
`1909` e token do técnico dessa equipe. A API respondeu `HTTP 201`, confirmando
o vínculo correto após a reconstrução da imagem Docker da API.

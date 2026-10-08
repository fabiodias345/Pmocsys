# Dutos: conformidade e envio do link do robô

## Decisão

- As perguntas passam a ser “Isolamento dos dutos em bom estado?” e “Dutos limpos, sem mofo ou umidade?”. Em ambas, “Não” exige descrição da não conformidade. Os IDs dos campos permanecem iguais, inclusive em rotas e rascunhos já salvos.
- Ao registrar o uso do robô, o app pede uma sessão de evidências à API. Se estiver offline, guarda o pedido junto à execução e tenta novamente quando a conexão voltar.
- A API cria ou recupera a mesma sessão para a execução e envia o link para a própria caixa Gmail conectada à empresa. O técnico não precisa encaminhar o link.
- A API registra o envio para evitar mensagens repetidas nas tentativas normais de sincronização. Se o Gmail não estiver conectado ou o envio falhar, a sessão e o link continuam disponíveis; o envio é tentado novamente sem bloquear o checklist.
- O app mostra “aguardando internet” antes da criação da sessão e mantém o link acessível na ordem pendente depois da criação. A ordem só conclui após receber os arquivos do robô e a sincronização ser confirmada.

## Integração

Preservar a identidade da execução no pedido de sessão, no registro offline e nas tentativas de sincronização. A API responde com código, URL e estado do e-mail. O servidor valida que a ordem de dutos pertence à equipe autenticada; a conta Gmail conectada à empresa fornece o remetente e o destinatário.

## Falhas

Falha de rede mantém a execução pendente. Falha no e-mail mantém o link salvo e mostra o estado pendente no app. Uma resposta rejeitada por ausência de sessão do robô não deve retirar a execução da fila de tentativas; a sessão é criada antes do envio do checklist.

## Aceite

Com “Não” em qualquer uma das duas perguntas, a descrição da não conformidade é obrigatória. Um serviço de dutos concluído offline cria o link ao reconectar; a empresa recebe o e-mail uma vez nas tentativas normais, e a ordem aguarda os arquivos. Sem Gmail, o link permanece recuperável no app.

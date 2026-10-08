# Execução offline no APK

## Objetivo

Permitir que o técnico baixe a rota com internet e continue o trabalho em áreas sem sinal. Rotas, checklists, respostas, fotos e assinaturas devem permanecer no aparelho até o servidor confirmar a sincronização.

## Desenho

- O app salva uma cópia da rota do dia, avaliações de salas e definições de checklist no SQLite, identificada por técnico, equipe e data. Uma atualização online substitui a cópia de forma atômica; sem rede, a tela abre a última cópia e informa quando ela foi atualizada.
- Rascunhos e execuções aguardando envio ficam no mesmo banco local. Respostas, justificativas, EPIs, horários, GPS e dados de responsável são salvos durante o preenchimento; reabrir o serviço restaura o rascunho.
- Fotos e imagens de assinaturas ficam em arquivos no armazenamento privado do app. O banco guarda referências aos arquivos, evitando manter mídia grande em preferências ou em memória apenas.
- Finalizar offline grava a execução completa na fila local e libera o técnico para seguir. Ao recuperar conexão, ao retomar o app ou em tentativas periódicas enquanto aberto, o sincronizador envia registros pendentes.
- Cada execução tem um identificador estável. A API usa esse identificador para reconhecer uma repetição após perda da resposta e devolver confirmação sem duplicar a execução.
- Um registro permanece local até a API retornar `synced`. Falhas de rede mantêm o registro para nova tentativa; rejeições permanecem salvas com o motivo para correção.
- A tela Serviços mostra a quantidade de execuções ainda não confirmadas e identifica o estado de cada serviço. A contagem só diminui após confirmação do servidor.
- Registros pendentes são particionados por técnico; logout ou troca de data não os apaga nem expõe rascunhos de outro técnico. A sincronização exige autenticação do técnico proprietário.
- Integrações que exigem ação online, como criar link de laboratório ou sessão para evidências de robô, são adiadas até haver conexão. Se a API exigir arquivos externos do robô, o serviço continua pendente até o upload e a confirmação final.

## Segurança e escopo

Dados e mídias ficam no armazenamento privado do aplicativo e são vinculados ao técnico/equipe da sessão. A sincronização continua usando o endpoint autenticado existente, com suporte da API à chave idempotente. O trabalho cobre o app Flutter e o endpoint de sincronização; não altera o fluxo do painel web nem exige sincronização em segundo plano após o Android encerrar o app.

## Critérios de aceite

1. Depois de baixar a rota online, ativar modo avião ainda permite abrir os serviços e seus checklists, inclusive após fechar e reabrir o APK.
2. Respostas, justificativas, fotos e assinaturas podem ser gravadas e restauradas offline sem perda do rascunho.
3. Finalizar sem rede mantém o serviço na fila e atualiza o contador visível.
4. Ao voltar a conexão, a execução é enviada e removida da fila somente após confirmação; uma repetição da mesma requisição não cria uma segunda execução.
5. Rejeições do servidor continuam visíveis com motivo e não são descartadas.

## Restrição de execução

Não executar testes automatizados sem pedido expresso do usuário.

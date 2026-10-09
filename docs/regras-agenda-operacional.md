# Regra oficial de distribuição das equipes

Este é o documento canônico das regras operacionais do PMOCSYS. A agenda e o
roteamento automático de O.S. devem seguir esta distribuição; documentos de
planejamento antigos não substituem estas regras.

> **AtualizaÃ§Ã£o vigente — 13/09/2026:** a agenda operacional Ã© gerada por
> dia, e nÃ£o por mÃªs. A seÃ§Ã£o 12 prevalece sobre regras anteriores de reserva
> mensal quando houver conflito.

Documento de referência das regras operacionais da agenda do PMOCSYS.

## 1. Equipes oficiais

O planejamento utiliza exatamente quatro equipes ativas:

| Equipe | Base | Prioridade automática | Apoio automático |
|---|---|---|---|
| Equipe 01 | HU | Filtros do mês; depois preventivas | Depois que filtros e preventivas terminarem, apoia corretivas junto da Equipe 02 |
| Equipe 02 | HU | Preventivas do mês | Depois que as preventivas terminarem, apoia corretivas junto da Equipe 01 |
| Equipe 03 | HU | Corretivas | Sem corretivas abertas, apoia as preventivas da Equipe 02 |
| Equipe 04 | AEHU | Corretivas; depois todos os filtros do mês; por último preventivas | Atua somente conforme a fila do AEHU |

Não existe uma quinta equipe na operação.

## 2. Serviços oficiais

Os tipos de serviço utilizados no planejamento são:

- Limpeza de filtros;
- Limpeza de dutos fancoil;
- Manutenção preventiva completa;
- Manutenção corretiva;
- Movimentação;
- Controle de pressão de salas;
- Qualidade do ar interior e cortina de ar como O.S. especializadas;
- QAI — Qualidade do Ar Interior;
- Exaustão.

- Cortina de ar.

## 3. Ciclos preventivos

- A limpeza de filtros deve percorrer todas as máquinas conforme o ciclo mensal definido para a operação.
- A higienização segue a periodicidade definida pela criticidade da máquina: alta, a cada 3 meses; média, a cada 6 meses; baixa ou não informada, a cada 12 meses.
- Uma máquina que será higienizada no mês não deve receber limpeza de filtro no mesmo mês.
- A máquina deve receber somente uma visita preventiva no mês quando a higienização estiver planejada.
- Serviços concluídos servem como referência para calcular o próximo vencimento.
- A limpeza da condensadora externa deve ocorrer uma vez por ano para cada máquina, independentemente do ciclo de limpeza da evaporadora.
- Quando a preventiva do dia incluir a condensadora, a agenda deve informar claramente ao técnico: **Limpar condensadora hoje**.
- A limpeza da evaporadora e a limpeza da condensadora devem ser controladas como etapas distintas da preventiva, mesmo quando pertencem à mesma visita.

## 4. Ordem automática de trabalho por equipe

### Equipe 1

- Executa os filtros do HU até terminar a demanda do mês.
- Depois dos filtros, executa as preventivas pendentes.
- Depois que filtros e preventivas do mês terminarem, apoia as corretivas junto da Equipe 02.

### Equipe 2

- Executa as preventivas do HU, incluindo higienização e condensadora.
- Quando não houver preventiva pendente no mês, apoia as corretivas junto da Equipe 01.

### Equipe 3

- Atende primeiro as corretivas do HU: corretiva, exaustão, pressão, qualidade do ar, cortina de ar e movimentação.
- Corretivas sem atribuição manual são encaminhadas automaticamente para ela.
- Quando não houver corretiva aberta, apoia as preventivas da Equipe 02.

### Equipe 4

- Atende as corretivas do AEHU primeiro.
- Sem corretiva aberta, conclui todos os filtros do mês.
- Só depois dos filtros conclui as preventivas do AEHU.
- A regra de especialização das equipes HU não se aplica a ela.

## 5. Atribuição manual

No modo manual, o administrador escolhe a equipe e o serviço sem as prioridades
automáticas acima. A atribuição manual prevalece sobre as regras automáticas.
## 6. Corretivas prioritárias

- Ao entrar uma corretiva crítica, ela deve ser priorizada imediatamente.
- A corretiva do HU deve ser encaminhada para a Equipe 3.
- Preventivas não são apagadas por causa de corretivas: permanecem com a Equipe 2 e, após concluir os filtros do mês, também podem ser atendidas pela Equipe 1.
- Serviços já iniciados não podem ser transferidos automaticamente.
- Serviços planejados ou ainda não iniciados podem ser redistribuídos.
- A Equipe 3 permanece dedicada às corretivas após concluir cada atendimento.

## 7. Escala excepcional diária

Somente o administrador pode configurar a atuação excepcional de uma equipe para uma data específica.

Exemplos de exceção: alterar a atividade da Equipe 1 ou 2 exige escala diária explícita do administrador.

A escala diária:

- vale somente para a data escolhida;
- tem prioridade sobre o modo automático daquele dia;
- não altera a função oficial da equipe;
- registra equipe, modo original, modo aplicado, unidade de origem, unidade de destino, serviços permitidos, motivo, administrador e data/hora;
- pode ser restaurada para o modo padrão antes do início do dia;
- recalcula capacidade e compatibilidade dos serviços;
- alerta quando causar atraso em filtros ou higienizações.

Modos permitidos: Automático, Filtros, Higienização, Corretivas, Apoio ao HU, Apoio ao AEHU e Desativada.

## 8. Dias não úteis

- Finais de semana, feriados nacionais e bloqueios cadastrados não recebem geração de agenda.
- Feriados municipais, pontos facultativos e fechamentos excepcionais devem ser cadastrados pelo administrador.
- Serviços não executados por causa de um dia bloqueado devem rolar para o próximo dia útil.

## 9. Capacidade e redistribuição

- A agenda não pode ultrapassar a capacidade diária da equipe.
- O excedente permanece aberto e é levado para o próximo dia útil.
- A redistribuição deve respeitar base, função, modo diário e tipo de serviço permitido.
- O sistema deve sugerir apoio quando uma unidade não tiver capacidade suficiente.
- A transferência entre equipes ou unidades depende de aprovação do administrador, salvo regras automáticas de prioridade crítica.

## 10. Integridade e histórico

- Regenerar a agenda não pode duplicar a mesma máquina e o mesmo serviço no período.
- Serviços concluídos não devem ser apagados pela limpeza da agenda.
- A exclusão visual ou desativação de uma equipe não deve remover o histórico operacional.
- Toda decisão excepcional deve permanecer auditável.

## 11. Chuva e serviços em áreas externas

- A limpeza da condensadora instalada em área descoberta não deve ser executada durante chuva ou quando houver risco operacional de chuva no período do serviço.
- A previsão de chuva deve afetar somente a etapa externa da condensadora, não a preventiva inteira. A equipe pode executar a evaporadora e outras atividades internas ou protegidas.
- Se a chuva impedir a condensadora, a etapa deve ficar como pendente por condição climática e ser reagendada para o próximo dia útil adequado, sem marcar a preventiva completa como concluída.
- A previsão do tempo da Agenda Operacional deve ser consultada antes da geração e exibida junto da data selecionada.
- Quando houver previsão de chuva, a agenda deve evitar reservar serviços externos de condensadoras e priorizar serviços internos ou protegidos.
- O serviço externo não deve ser cancelado como concluído. Ele deve permanecer pendente para o próximo período útil com condição adequada.
- A equipe deve registrar o motivo do reagendamento como condição climática.
- A regra não bloqueia automaticamente serviços internos, corretivas emergenciais ou atividades em áreas cobertas; a compatibilidade deve ser avaliada pelo tipo de serviço e pelo local.
- A temperatura exibida pela API de tempo é informativa. A decisão de não executar a limpeza externa deve considerar principalmente chuva prevista, probabilidade de chuva e condição observada no local.
## Roteamento automático de O.S.

Toda nova O.S. operacional é encaminhada automaticamente pela unidade e pela função oficial das equipes. O administrador acompanha a fila e intervém somente em exceções, falta de capacidade ou escala especial.

| Tipo | HU | AEHU |
|---|---|---|
| Filtros | Equipe 01 | Equipe 04, depois das corretivas |
| Preventivas e dutos | Equipe 02; Equipe 01 após os filtros; Equipe 03 quando sem corretivas | Equipe 04, depois dos filtros |
| Corretivas | Equipe 03; Equipes 01 e 02 como apoio após concluir suas filas | Equipe 04 |

Entre equipes compatíveis, o sistema escolhe a de menor carga e respeita a capacidade disponível. Corretivas urgentes e de alta prioridade ficam liberadas para envio ao técnico; as demais permanecem pendentes para a triagem normal. Sem equipe compatível ou capacidade, a O.S. fica sem equipe e é sinalizada para redistribuição. Serviços já iniciados não são movidos automaticamente.

## 12. GeraÃ§Ã£o diÃ¡ria e operaÃ§Ã£o do administrador

Esta Ã© a regra vigente para a agenda. O sistema nÃ£o deve gerar ou reservar
automaticamente serviÃ§os para o mÃªs inteiro.

### 12.1 GeraÃ§Ã£o somente da data escolhida

- O administrador seleciona uma data especÃ­fica e gera somente a agenda desse dia.
- O botÃ£o da interface deve ser identificado como **Gerar agenda do dia**.
- A periodicidade, o histÃ³rico e a criticidade definem quais mÃ¡quinas sÃ£o elegÃ­veis e a ordem de prioridade, mas nÃ£o criam tarefas para outras datas.
- A geraÃ§Ã£o nÃ£o deve ultrapassar a capacidade das equipes ativas na data.
- O excedente permanece elegÃ­vel para uma geraÃ§Ã£o futura; nÃ£o Ã© criado automaticamente em outro dia.

### 12.2 Quantidade informada pelo administrador

Antes de confirmar a geraÃ§Ã£o, o administrador informa a quantidade desejada
por tipo de serviÃ§o, por exemplo:

- limpeza de filtros;
- preventiva completa;
- higienizaÃ§Ã£o;
- demais tipos que estejam habilitados para a operaÃ§Ã£o.

O sistema deve gerar no mÃ¡ximo a quantidade solicitada. Se existirem menos
mÃ¡quinas elegÃ­veis, deve gerar somente as disponÃ­veis e informar o saldo.
Se jÃ¡ houver serviÃ§os abertos para a mesma data, deve informar o que jÃ¡ foi
gerado antes de adicionar novos serviÃ§os.

### 12.3 Equipes disponÃ­veis no dia

- O administrador pode marcar uma equipe como disponÃ­vel, limitada,
  remanejada ou desativada para uma data especÃ­fica.
- Equipe desativada nÃ£o recebe novas tarefas nessa data.
- A desativaÃ§Ã£o exige motivo, como ausÃªncia de tÃ©cnico, doenÃ§a, folga,
  treinamento ou indisponibilidade operacional.
- A exceÃ§Ã£o vale somente para o dia escolhido e nÃ£o altera a funÃ§Ã£o oficial
  nem o histÃ³rico da equipe.
- Quando apenas um tÃ©cnico estiver ausente, o administrador deve poder
  substituir o tÃ©cnico ou reduzir a capacidade sem desligar toda a equipe.
- A distribuiÃ§Ã£o considera somente equipes ativas, capacidade, base, funÃ§Ã£o
  e tipos de serviÃ§o permitidos.

### 12.4 GeraÃ§Ã£o manual por equipe

O administrador deve poder gerar uma rota manual para uma equipe especÃ­fica,
informando data, tipo de serviÃ§o, quantidade, setor e critÃ©rio de prioridade.
Essa operaÃ§Ã£o tambÃ©m respeita indisponibilidade, capacidade e bloqueio contra
duplicidade.

### 12.5 Limpeza da agenda

- A interface deve manter **Limpar este dia**.
- O botÃ£o **Limpar agenda inteira** deve ser removido da operaÃ§Ã£o normal para
  impedir apagamento acidental da programaÃ§Ã£o de vÃ¡rios dias.
- ServiÃ§os concluÃ­dos nunca sÃ£o apagados.
- A limpeza de um dia remove somente serviÃ§os abertos daquele dia e deve
  registrar o administrador e o motivo.

### 12.6 AtualizaÃ§Ã£o do APK

- Depois da geraÃ§Ã£o na web, o APK consulta a rota do dia automaticamente.
- Enquanto o tÃ©cnico estiver na tela de filtros, a rota Ã© atualizada
  periodicamente, sem fechar ou reabrir o aplicativo.
- Ao voltar do segundo plano, o APK consulta a rota imediatamente.
- O tÃ©cnico visualiza somente as mÃ¡quinas atribuÃ­das Ã  sua equipe e Ã  data
  atual.
- O botÃ£o **FILTROS** abre a lista de limpezas do dia, e nÃ£o diretamente o
  checklist.
- Antes de iniciar o checklist, o QR Code da mÃ¡quina deve ser confirmado.
  CÃ³digo divergente bloqueia o serviÃ§o e deve ser registrado.
- A execuÃ§Ã£o do checklist deve guardar a mÃ¡quina, o tÃ©cnico, a equipe, a
  ordem, o serviÃ§o, a data e as evidÃªncias coletadas.

### 12.7 Integridade da geraÃ§Ã£o diÃ¡ria

- A mesma mÃ¡quina nÃ£o recebe duas tarefas abertas do mesmo tipo na mesma
  data.
- A trava financeira e a regra de uma execuÃ§Ã£o preventiva por ciclo continuam
  vÃ¡lidas, salvo autorizaÃ§Ã£o expressa e auditÃ¡vel do administrador.
- Regerar o mesmo dia Ã© idempotente: nÃ£o duplica serviÃ§os jÃ¡ existentes.
- Tarefas nÃ£o executadas permanecem pendentes para decisÃ£o administrativa;
  nÃ£o sÃ£o silenciosamente apagadas.
- Toda geraÃ§Ã£o, ediÃ§Ã£o, desativaÃ§Ã£o, limpeza ou transferÃªncia deve registrar
  usuÃ¡rio, data/hora, data operacional, equipe, quantidade e motivo quando
  aplicÃ¡vel.

## Trava financeira contra duplicidade

Uma máquina não pode receber duas execuções preventivas faturáveis do mesmo tipo no mesmo ciclo. A higienização realizada ou programada no mês suprime a limpeza de filtros desse mês, pois a higienização já inclui a lavagem dos filtros. A trava vale para geração automática, atendimento especial, redistribuição, reagendamento, operação offline e sincronização do APK. Nova execução somente é permitida com autorização expressa do administrador, motivo obrigatório e registro auditável.

## 14. Planejamento diário

### Automático

A geração diária segue a prioridade por equipe definida na seção 4.

### Manual

- Para a data escolhida, o administrador define a atividade de cada equipe: filtros, preventivas, corretivas ou desabilitada.
- A escolha manual substitui as transições automáticas daquele dia.
- O administrador pode escolher a equipe para cada serviço; as prioridades automáticas não restringem a escolha manual.
- Corretivas abertas são atribuídas às equipes selecionadas para corretivas.
- Para preventivas, o administrador escolhe a etapa: evaporadora, condensadora ou ambas.
## 15. Roteamento automático de O.S.

- Sem equipe indicada, corretivas do HU vão primeiro para a Equipe 03; quando não há corretiva aberta, a Equipe 03 também pode receber preventivas.
- Filtros do HU vão para a Equipe 01; preventivas e dutos vão primeiro para a Equipe 02, depois para a Equipe 01 quando os filtros terminarem e para a Equipe 03 quando não houver corretivas abertas.
- A Equipe 04 recebe serviços do AEHU; no automático, corretivas têm prioridade, depois filtros e por último preventivas.
- Depois que as filas de filtros e preventivas terminarem, as Equipes 01 e 02 ficam elegíveis para apoiar corretivas.
- Com equipe indicada, a equipe selecionada é mantida.
- No AEHU, a Equipe 04 atende todos os serviços seguindo a ordem corretivas, filtros e preventivas.
- Duto permanece do tipo `duct` e abre o checklist de dutos.
## 16. Padrões persistentes de capacidade por equipe

### 16.1 Escopo configurável

O planejamento automático inicia sempre com os padrões persistentes da equipe.
Somente dois limites podem ser alterados:

- quantidade diária de limpeza de filtros;
- quantidade diária de preventiva/higienização.

Preventiva e higienização representam a mesma capacidade operacional para este
planejamento. A corretiva não tem meta diária configurável e continua seguindo
as regras de prioridade, elegibilidade e disponibilidade já definidas.

### 16.2 Permissões por estabelecimento

| Perfil | Pode alterar os padrões de capacidade |
|---|---|
| Administrador HU | Equipes HU 1, HU 2 e HU 3 |
| Administrador AEHU | Equipe AEHU |
| Master | Todas as equipes |

Nenhum administrador HU altera padrão do AEHU e nenhum administrador AEHU
altera padrão das equipes HU. A regra de separação de estabelecimentos continua
valendo para a geração automática e manual.

### 16.3 Efeito do salvamento

- O administrador informa o novo limite e confirma a ação **Salvar como novo padrão**.
- O valor salvo substitui o padrão anterior e passa a ser usado pelas próximas
  gerações automáticas, sem precisar ser repetido diariamente.
- A tela da agenda sempre abre no modo **Automático**, mesmo que o administrador
  tenha usado o modo Manual antes de sair ou recarregar a página.
- Ao abrir, o Automático exibe e usa os últimos padrões persistidos; o modo
  Manual continua sendo somente uma exceção da geração em curso.
- A alteração não modifica serviços já gerados, iniciados ou concluídos.
- A corretiva permanece sem quantidade fixa: uma corretiva prioritária continua
  seguindo as regras de prioridade e elegibilidade do mês.
- As condições para apoio automático em corretivas seguem a seção 4.

### 16.4 Auditoria

Cada alteração persistente deve registrar equipe, estabelecimento, tipo de
capacidade, valor anterior, novo valor, administrador responsável e data/hora.
O histórico deve permanecer consultável para rastrear a origem de qualquer
mudança de produtividade planejada.

## 17. Listagem e contagem das O.S. na agenda

A listagem combina O.S. operacionais abertas previstas até a data selecionada e O.S. concluídas nessa data. Conclusões usam o fuso `America/Sao_Paulo`, para manter os indicadores da agenda alinhados ao dia local. Dutos (`service_type = 'duct'`) aparecem no roteiro e contam entre as corretivas exibidas para a equipe. Os indicadores separam pendentes de concluídas.

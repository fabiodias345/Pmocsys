# Regras da Agenda Operacional

Documento de referência das regras operacionais da agenda do PMOCSYS.

## 1. Equipes oficiais

O planejamento utiliza exatamente quatro equipes ativas:

| Equipe | Base | Função principal | Atuação complementar |
|---|---|---|---|
| Equipe 1 | HU | Limpeza de filtros | Apoia higienização quando concluir a demanda de filtros |
| Equipe 2 | HU | Higienização | Mantém prioridade na higienização planejada |
| Equipe 3 | HU | Manutenção corretiva | Apoia higienização quando não houver corretiva prioritária |
| Equipe 4 | AEHU | Filtros, higienização e corretiva | Pode apoiar o HU mediante solicitação e escala do administrador |

Não existe uma quinta equipe na operação.

## 2. Serviços oficiais

Os tipos de serviço utilizados no planejamento são:

- Limpeza de filtros;
- Limpeza de dutos fancoil;
- Manutenção preventiva completa;
- Manutenção corretiva;
- Movimentação;
- Controle de pressão de salas;
- QAI — Qualidade do Ar Interior;
- Exaustão.

## 3. Ciclos preventivos

- A limpeza de filtros deve percorrer todas as máquinas conforme o ciclo mensal definido para a operação.
- A higienização segue a periodicidade definida pela criticidade da máquina: alta, a cada 3 meses; média, a cada 6 meses; baixa ou não informada, a cada 12 meses.
- Uma máquina que será higienizada no mês não deve receber limpeza de filtro no mesmo mês.
- A máquina deve receber somente uma visita preventiva no mês quando a higienização estiver planejada.
- Serviços concluídos servem como referência para calcular o próximo vencimento.
- A limpeza da condensadora externa deve ocorrer uma vez por ano para cada máquina, independentemente do ciclo de limpeza da evaporadora.
- Quando a preventiva do dia incluir a condensadora, a agenda deve informar claramente ao técnico: **Limpar condensadora hoje**.
- A limpeza da evaporadora e a limpeza da condensadora devem ser controladas como etapas distintas da preventiva, mesmo quando pertencem à mesma visita.

## 4. Prioridade de distribuição

A agenda deve distribuir os serviços nesta ordem:

1. Corretivas críticas;
2. Corretivas normais;
3. Higienizações vencidas ou próximas do vencimento;
4. Limpeza de filtros;
5. Demais serviços preventivos compatíveis com a equipe.

Dentro de cada grupo, o sistema deve considerar vencimento, criticidade, setor e capacidade disponível.

## 5. Regras das equipes

### Equipe 1

- Executa primeiro a limpeza de filtros do HU.
- Quando a demanda de filtros do período estiver concluída, pode apoiar a higienização.
- Não deve abandonar filtros vencidos para executar uma atividade complementar.
- Pode ser remanejada pelo administrador em uma escala excepcional diária.

### Equipe 2

- É a equipe principal de higienização do HU.
- Recebe as higienizações planejadas conforme capacidade e vencimento.
- Pode ser remanejada pelo administrador para apoiar corretivas ou outra unidade em um dia específico.
- A alteração não muda sua função oficial permanente.

### Equipe 3

- É especializada em manutenção corretiva.
- Uma corretiva crítica deve ser enviada para ela e aparecer como prioridade.
- Enquanto houver corretiva prioritária, a equipe não deve receber higienização comum.
- Quando não houver corretiva pendente ou prioritária, pode apoiar a higienização.
- Se a demanda de higienização não couber na capacidade da equipe, o sistema deve redistribuir os serviços compatíveis para outras equipes.

### Equipe 4

- Tem base no AEHU.
- Executa filtros, higienização e corretivas do AEHU.
- Quando houver necessidade, pode ser solicitada para apoiar o HU.
- O deslocamento temporário deve registrar origem AEHU, destino HU, data, motivo e administrador responsável.
- A equipe pode retornar ao AEHU no dia seguinte sem alterar seu cadastro oficial.

## 6. Corretivas prioritárias

- Ao entrar uma corretiva crítica, ela deve ser priorizada imediatamente.
- A corretiva deve ser encaminhada para a equipe especializada disponível.
- Higienizações planejadas para uma equipe ocupada por corretiva não devem ser apagadas: permanecem abertas para redistribuição ou rolagem.
- Serviços já iniciados não podem ser transferidos automaticamente.
- Serviços planejados ou ainda não iniciados podem ser redistribuídos.
- Quando a corretiva for concluída, a equipe volta a ser elegível para sua atuação complementar na próxima distribuição.

## 7. Escala excepcional diária

Somente o administrador pode configurar a atuação excepcional de uma equipe para uma data específica.

Exemplos: Equipe 1 em corretiva no HU; Equipe 2 em corretiva no HU; Equipe 3 apoiando o AEHU; Equipe 4 apoiando o HU.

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
| Corretiva | Equipe 3 | Equipe 4 |
| Duto | Equipe 2; Equipe 3 como apoio | Equipe 4 |
| Exaustão, Pressão e QAI | Equipe 3; Equipe 2 como apoio | Equipe 4 |
| Movimentação | Equipe 1; Equipe 2 como apoio | Equipe 4 |

Entre equipes compatíveis, o sistema escolhe a de menor carga e respeita a capacidade disponível. Corretivas urgentes e de alta prioridade ficam liberadas para envio ao técnico; as demais permanecem pendentes para a triagem normal. Sem equipe compatível ou capacidade, a O.S. fica sem equipe e é sinalizada para redistribuição. Serviços já iniciados não são movidos automaticamente.

## Trava financeira contra duplicidade

Uma máquina não pode receber duas execuções preventivas faturáveis do mesmo tipo no mesmo ciclo. A higienização realizada ou programada no mês suprime a limpeza de filtros desse mês, pois a higienização já inclui a lavagem dos filtros. A trava vale para geração automática, atendimento especial, redistribuição, reagendamento, operação offline e sincronização do APK. Nova execução somente é permitida com autorização expressa do administrador, motivo obrigatório e registro auditável.

O histórico oficial de execuções (`pmoc_records`) também é consultado pelo planejador. Assim, uma limpeza registrada no histórico impede nova rota para a mesma máquina no ciclo, mesmo que não exista uma linha correspondente em `agenda_services`.

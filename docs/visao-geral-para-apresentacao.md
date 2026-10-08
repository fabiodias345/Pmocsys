# PMOCSYS — visão geral para apresentação

## Resumo executivo

O PMOCSYS é uma plataforma web e móvel para organizar a manutenção da climatização hospitalar do Hospital Universitário da Universidade Estadual de Londrina (HU/UEL) e do Ambulatório de Especialidades (AEHU). O HU é uma instituição pública estadual vinculada à UEL, universidade do Estado do Paraná; fica em Londrina, mas não é um hospital municipal nem um sistema da Prefeitura de Londrina. Reúne o cadastro dos equipamentos, o planejamento das preventivas, as ordens de serviço, o trabalho das equipes e os registros de execução em campo. O objetivo é dar à administração uma visão rastreável do que precisa ser feito, do que foi executado e das evidências disponíveis para fiscalização e medição.

O sistema está em desenvolvimento. Este material descreve recursos identificados no código e na documentação do projeto; disponibilidade no código não significa que cada fluxo já foi homologado em produção.

## Como o sistema funciona

1. **Organiza a frota:** cada equipamento fica associado ao estabelecimento, unidade e local, com identificação, setor, criticidade e QR Code.
2. **Planeja o trabalho:** a agenda calcula preventivas devidas, distribui tarefas entre equipes e respeita capacidade e dias de trabalho.
3. **Registra solicitações:** ordens especializadas guardam tipo de serviço, local, prioridade, equipamento, equipe e preço cadastrado.
4. **Orienta a execução:** o aplicativo técnico mostra a rota e o checklist adequado ao serviço; o técnico registra respostas e evidências.
5. **Fecha o ciclo documental:** o fechamento mensal reúne a execução em PDF, encaminha o PMOC ao engenheiro responsável para assinatura eletrônica via Assinafy e registra o retorno da assinatura.

## Funcionalidades

### 1. Frota e estabelecimentos

- Cadastro e consulta de equipamentos para HU e AEHU, com vínculo à unidade/cliente e ao local de execução.
- Identificadores FUEL e QR Code; marca, modelo, número de série e capacidade; setor e criticidade.
- Filtros por estabelecimento e setor. A identificação por QR também é usada no fluxo móvel.
- A carga de referência documentada é de 877 equipamentos (786 HU e 91 AEHU); é um número de referência, não uma contagem atualizada em tempo real.

### 2. Agenda preventiva

- Planejamento mensal de higienizações devidas e geração do roteiro de cada dia útil, com controle para evitar duplicidade.
- Periodicidades atuais: filtro a cada 30 dias; higienização a cada 90 dias para criticidade alta, 180 para média e 365 para baixa ou ausente.
- Considera histórico de execução, criticidade, setor, papel e capacidade diária da equipe. Uma higienização reservada ou concluída no mês suprime a limpeza de filtro concorrente daquele equipamento.
- Equipes operacionais têm funções de filtro, higienização, corretiva ou geral; o administrador pode selecionar modos diário automático, filtro, higienização ou desativado.
- Redistribui tarefas para equipe elegível e transfere excedentes a dias úteis seguintes. A demanda do AEHU que ultrapassa a capacidade pode pedir apoio do HU, sujeito à aprovação administrativa.
- Pula fins de semana, feriados calculados e datas bloqueadas manualmente. É possível consultar e administrar dias não úteis.
- A previsão do tempo informa condições para a etapa externa da condensadora; chuva ou probabilidade de chuva de 50% ou mais impede essa etapa no dia. Serviços internos continuam no planejamento.
- O administrador pode remover uma tarefa aberta, limpar um dia ou limpar a agenda aberta; serviços concluídos são preservados.

### 3. Ordens de serviço e serviços especiais

- Registra solicitações corretivas e serviços de dutos, exaustão, cortina de ar, pressão, qualidade do ar e movimentação.
- Inclui identificação da solicitação, descrição, local, prioridade, equipamento quando aplicável e equipe selecionada pelo administrador.
- Mantém as ordens de serviço separadas das tarefas preventivas da agenda.
- A qualidade do ar interior considera a classificação do ambiente: avaliação quadrimestral em áreas críticas (UTI, centro cirúrgico, CME e isolamento), semestral em áreas semicríticas (enfermarias, emergência e laboratórios), e sem rotina periódica automática nas demais áreas. Solicitações específicas ainda podem abrir uma ordem.
- Pode criar link seguro para envio de amostras ao laboratório; retorno e validação do laudo laboratorial ainda precisam ser concluídos/homologados.

### 4. Equipes e acessos

- Cadastro de equipes, técnicos e auxiliares, composição das equipes e capacidade diária.
- Registro e consulta de certificações NR10, NR11, NR12 e NR35 e suas datas. Esses registros apoiam o controle administrativo; não são certificação legal emitida pelo sistema.
- Perfis previstos: administrador geral, administrador técnico (HU) e administrador financeiro (AEHU), com escopos distintos.
- Cadastro administrativo exige e-mail institucional `@uel.br` e confirmação por link válido por 24 horas. O envio real depende da configuração da integração de e-mail.
- O isolamento dos perfis e dos dados entre estabelecimentos está implementado em partes e ainda requer homologação abrangente.

### 5. Aplicativo de execução em campo

- Aplicativo para técnicos com acesso por credencial própria, rota de serviços e informações do equipamento.
- Leitura e conferência do QR Code antes do serviço.
- Checklists específicos por tipo de serviço, com campos dinâmicos, respostas, medições e observações conforme o caso.
- Captura de fotos, localização GPS e assinatura quando aplicável; envio/sincronização dos registros com a API e ledger de execução.
- O fluxo comum registra início e término, data/hora, localização GPS, EPIs, condições de risco, observações, fotos e identificação/assinatura do responsável do setor ou justificativa de ausência/recusa.
- Há fluxos especializados para filtros, dutos, corretivas, higienização/condensadora, pressão, qualidade do ar, movimentação e avaliações de ambientes.
- O aplicativo e a sincronização estão em desenvolvimento e precisam de homologação em aparelhos reais. A fila offline persistente completa não está concluída; a integração de laudos laboratoriais também permanece pendente.

### 6. Painel, relatórios, financeiro e PMOC

- Visão geral com indicadores de ordens de serviço e execução das equipes.
- Relatórios com filtros de período, estabelecimento/equipamento/local, tipo e status; consulta na tela, impressão e exportação PDF/CSV conforme o relatório.
- **Fechamento mensal e geração do PMOC:** o serviço gera um dossiê PDF da competência, organizado por local, setor e equipamento. Consolida máquinas previstas, intervenções, respostas de checklist e evidências disponíveis; destaca quantitativos previstos, executados, pendentes e com evidência incompleta. O PDF é preparado para revisão do responsável técnico antes da assinatura.
- **Assinatura eletrônica:** o fechamento mensal integrado envia o PDF à Assinafy, direciona a assinatura ao engenheiro responsável cadastrado e encaminha cópias aos destinatários configurados. Webhook acompanha eventos de envio, assinatura ou recusa; após assinatura, o sistema tenta obter e guardar o PDF certificado. O sistema mantém status, eventos, versão/revisão e hash do documento.
- A geração do dossiê e o envio dependem dos dados de assinatura e destinatários e das credenciais Assinafy estarem configurados; a operação ponta a ponta deve ser homologada no ambiente institucional. A geração mensal atual é para o HU; a prévia PDF está disponível por estabelecimento (HU/AEHU).
- **Auditoria e medição:** relatórios filtráveis por período, QR/FUEL, setor, local, status e tipo mostram execução e presença de checklist, foto, assinatura e GPS. Esses registros dão suporte à fiscalização contratual, conferência de evidências e análise de pendências.
- **Fechamento mensal para pagamento da contratada:** o módulo financeiro soma os serviços registrados como concluídos na competência, separa quantidades por tipo, aplica os preços unitários registrados para calcular subtotais e total geral e gera demonstrativo em PDF para conferência administrativa e preparação da documentação de pagamento. O cálculo considera os preços gravados na execução quando disponíveis e sinaliza serviços sem preço ou com preço histórico.
- Esse controle vincula a medição ao que consta como executado no sistema, reduz conferência manual e ajuda a prevenir pagamento por serviço sem registro concluído. Cada execução pode ser auditada por equipamento e confrontada com checklist, fotos, data e hora, GPS, equipe e assinatura/identificação do responsável do setor ou justificativa registrada. O relatório também permite localizar evidências incompletas.
- O demonstrativo é base de conferência e instrução do pagamento; aprovação/ateste pelo fiscal, documentação fiscal e liquidação/pagamento bancário continuam no fluxo administrativo competente. A qualidade do controle depende de a execução e suas evidências serem registradas corretamente.
- A prévia do PMOC pode ser consultada em PDF por estabelecimento e competência, reunindo máquinas previstas e execuções registradas.
- Cadastro de preços unitários ativos por tipo de serviço e estimativa de valor da ordem a partir da quantidade.
- O cadastro de preços e valores estimados não representa aprovação de medição, emissão de cobrança ou pagamento bancário. O fechamento financeiro e a comprovação completa ainda demandam homologação e consolidação do fluxo.
- O PDF técnico e a integração de assinatura já estão implementados no código; a configuração das credenciais, webhook e contatos e a homologação operacional determinam se o ciclo está ativo no ambiente usado.

### 7. Leitura assistida e integrações

- A plataforma integra IA como apoio operacional e de auditoria. Além da leitura assistida de imagens/solicitações para sugerir o preenchimento de campos, a capacidade inteligente deve acompanhar alertas de vencimento das NRs cadastradas e analisar o histórico dos equipamentos para identificar reincidência de falhas, destacar casos que merecem atenção e sugerir avaliação de substituição ao gestor.
- A IA transforma dados e histórico em alertas e recomendações úteis para a gestão: não substitui a inspeção técnica, não declara uma máquina condenada e não decide a substituição, que cabe ao responsável humano.
- Requer configuração de chave e modelo compatível; integração externa ainda não foi homologada. A IA não aprova serviços nem substitui a decisão administrativa.
- A consulta meteorológica usa serviço externo e pode ficar indisponível; a falha não deve impedir o planejamento dos serviços internos.
- E-mail institucional e link para laboratório também dependem das respectivas configurações e validação ponta a ponta.

### 8. Hospedagem e continuidade do serviço

O sistema precisa de hospedagem externa adequada para permanecer disponível e receber atualizações. A UEL não disponibiliza espaço de servidor institucional para esta aplicação e a equipe não dispõe de servidores Linux próprios para hospedá-la. Por isso, o Termo de Referência prevê que a empresa vencedora da contratação disponibilize o espaço necessário em servidor como requisito do serviço. A estimativa informada para essa hospedagem é de aproximadamente R$ 100 por mês; o valor final depende da proposta e das condições contratuais. A hospedagem contratada deve manter o acesso ao sistema, seus dados e as rotinas de backup conforme os requisitos que forem estabelecidos.

### 9. Dimensão financeira do ETP

O ETP anexado estima preliminarmente entre **R$ 1,2 milhão e R$ 2,4 milhões por ano** para os serviços de manutenção. Prevê também teto anual de **R$ 500 mil para peças**, sob demanda e com relatório técnico, pesquisa de preços, autorização prévia e nota fiscal. Somados para dimensionar a escala, representam **R$ 1,7 milhão a R$ 2,9 milhões por ano**. Como o ETP prevê contrato decorrente de até 60 meses, a multiplicação simples por cinco anos resultaria em **R$ 8,5 milhões a R$ 14,5 milhões** se o período máximo fosse contratado e os valores anuais permanecessem iguais; isso é apenas uma projeção aritmética, não o valor final do edital, contrato ou gasto efetivo. O próprio ETP informa que a pesquisa formal de preços ainda deve confirmar e precisar a estimativa.

Essa dimensão reforça o papel do PMOCSYS como ferramenta de governança: registrar cada serviço e evidência, consolidar a medição mensal e permitir que fiscais confiram a execução antes do ateste e do pagamento. Valores expressivos devem ser apresentados junto do mecanismo de controle, deixando claro que o sistema não autoriza sozinho o pagamento.

## Benefícios esperados para a gestão pública

- Visibilidade centralizada da frota e da programação de manutenção.
- Rastreabilidade entre equipamento, solicitação, equipe, execução e evidências registradas.
- Menos controle manual e menor risco de duplicidade ou perda de histórico.
- Medição mensal baseada nos serviços concluídos, com quantidades, preços, subtotais, total e alertas de preço ausente para apoiar a conferência do pagamento à contratada.
- Melhor acompanhamento da capacidade das equipes e de serviços pendentes.
- Trilha de auditoria que liga serviço, equipamento, data/hora, local/GPS, equipe, checklist, fotos e assinatura/justificativa, fortalecendo fiscalização contratual e prestação de contas.

## Auditoria, CCIH e referências técnicas

O desenho funcional do PMOCSYS está alinhado ao modelo institucional descrito no ETP de climatização: registro digital das atividades, checklists padronizados, fotos, GPS e assinaturas; relatórios e documento mensal do PMOC como insumos de fiscalização, medição e auditoria; e atenção à classificação sanitária dos ambientes. A documentação do projeto descreve avaliações de pressão e qualidade do ar por sala, campanhas programáveis e periodicidade diferenciada conforme criticidade. Para pressão, a regra padrão é semanal em áreas críticas e mensal em semicríticas; para QAI, quadrimestral em áreas críticas e semestral em semicríticas, com possibilidade de frequência justificada.

O ETP institucional relaciona esse modelo ao plano da CCIH e prevenção de infecções relacionadas à assistência à saúde (IRAS), e indica como referências a Lei 13.589/2018, Portaria MS 3.523/1998, RE ANVISA 09/2003 e normas ABNT aplicáveis, inclusive NBR 17037. O sistema organiza evidências e controles para apoiar esse atendimento; conformidade efetiva depende também da execução correta, dos laudos laboratoriais, da responsabilidade técnica, das calibrações e demais requisitos contratuais/sanitários. O software, isoladamente, não certifica conformidade nem substitui a avaliação do engenheiro, da CCIH ou da Vigilância Sanitária.

## Situação e limites importantes

O projeto já contém interface administrativa, API, banco de dados, agenda, cadastros, ordens, relatórios e aplicativo de campo em desenvolvimento. A documentação de referência é de 29/09/2026; a apresentação deve atualizar a situação antes de afirmar disponibilidade atual.

Ainda exigem conclusão ou homologação: permissões em todos os fluxos, operação do aplicativo em aparelhos reais, sincronização e auditoria ponta a ponta, retorno do laboratório, configuração e validação das análises inteligentes de vencimento/reincidência, e-mail, medição/faturamento definitivo, configuração e operação produtiva da assinatura Assinafy, hospedagem e backup. O código já contém geração do dossiê mensal e integração Assinafy; sua presença não confirma que credenciais, webhook e processo institucional estejam ativos. A estimativa de hospedagem é aproximada e não é cotação final. O endereço público pode apresentar uma versão anterior da interface. O sistema não migra automaticamente dados do legado, não efetua pagamentos bancários e não certifica conformidade legal por si só.

## Roteiro sugerido para apresentação

1. **Desafio:** manter equipamentos essenciais e serviços hospitalares organizados, com histórico confiável.
2. **Solução:** demonstrar frota e separação HU/AEHU.
3. **Planejamento:** explicar periodicidade, agenda, capacidade das equipes e prevenção de duplicidades.
4. **Execução:** mostrar ordem, roteiro do aplicativo, QR Code, checklist e evidências.
5. **Auditoria e responsabilidade técnica:** demonstrar como o dossiê mensal evidencia previsto, executado e pendente, e como o PDF segue para assinatura do engenheiro pela Assinafy.
6. **Medição da contratada:** mostrar como o fechamento reúne somente serviços concluídos na competência, calcula quantidades e valores por serviço e gera demonstrativo para conferência do pagamento, com evidências rastreáveis da execução.
7. **CCIH e qualidade do ar:** explicar o cadastro de ambientes críticos, a agenda de avaliações e o uso dos laudos como evidência complementar.
8. **Inteligência artificial:** mostrar como alertas de NRs e padrões de falha apoiam a priorização da manutenção e a avaliação de substituição pelo gestor.
9. **Continuidade e hospedagem:** explicar que o Termo de Referência exige hospedagem fornecida pela contratada, dado que a UEL não oferece esse espaço institucional e não há servidor Linux próprio; usar R$ 100 mensais apenas como estimativa preliminar.
10. **Próximos passos:** confirmar operação produtiva da assinatura, homologar campo, permissões, laudos, IA e medição antes de ampliar o uso oficial.

## Glossário

- **PMOC:** Plano de Manutenção, Operação e Controle dos sistemas de climatização.
- **HU:** Hospital Universitário.
- **AEHU:** Ambulatório de Especialidades do Hospital Universitário.
- **O.S.:** ordem de serviço.
- **FUEL:** identificador patrimonial usado no cadastro da frota.
- **CME:** Central de Material e Esterilização.
- **QAI:** qualidade do ar interior.

## Referências do projeto

- [PRD e estado funcional detalhado](../prd.md)
- [Resumo operacional](../resumo.md)
- [Visão do projeto](../MAIN/PROJECT.md)
- [Regras da agenda](regras-agenda-operacional.md)
- [Estado atual](estado-atual.md)
- [Dashboard](visao-geral-dashboard.md)
- [ETP institucional de climatização — requisitos, CCIH e fiscalização](contratos/markdown/ETP_Climatizacao_HU_Ar_Condicionado.md)

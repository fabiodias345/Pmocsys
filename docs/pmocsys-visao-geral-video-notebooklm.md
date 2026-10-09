# PMOCSYS — visão geral e roteiro institucional para NotebookLM

## Objetivo do material

Esta fonte reúne uma visão acessível do PMOCSYS e orienta a criação de um vídeo institucional para a direção do campus e gestores de infraestrutura. O vídeo deve explicar como a plataforma organiza informações de manutenção de climatização do HU/UEL e do AEHU, sem afirmar que todos os recursos estão homologados ou disponíveis em produção.

**Público:** gestores públicos, direção do campus, infraestrutura e fiscalização contratual.  
**Idioma e tom:** português brasileiro; profissional, claro, acessível e objetivo.  
**Duração sugerida:** 4 a 6 minutos.  
**Ideia central:** o PMOCSYS reúne dados e registros da manutenção para apoiar organização, rastreabilidade e acompanhamento pela gestão.

## Como interpretar as fontes

- O **ETP** descreve a necessidade, o contexto operacional e os resultados esperados da contratação. Ele não comprova, por si só, que cada funcionalidade já está implantada.
- O **PRD** e `docs/estado-atual.md` registram o escopo implementado, parcial e ainda não homologado. Devem orientar afirmações sobre o estado atual do produto.
- `docs/visao-geral-para-apresentacao.md` resume capacidades identificadas no projeto, mas também registra dependências de configuração e homologação.
- Use telas, PDFs e dados apenas como demonstração do que está visível na fonte correspondente. Não transforme metas do ETP em resultados alcançados.

Há divergência na quantidade de equipamentos: a visão geral cita 877 (786 HU e 91 AEHU), enquanto o ETP estima aproximadamente 878 e inclui outras dependências. **Não informe uma quantidade no vídeo** até que a base e o escopo sejam reconciliados. A aplicação atual documenta HU e AEHU; não generalize automaticamente para todas as unidades citadas no ETP.

## Visão geral do projeto

O PMOCSYS é um sistema web e móvel em desenvolvimento para organizar o planejamento e o acompanhamento da manutenção de equipamentos de climatização. O escopo documentado abrange cadastro da frota, agenda preventiva, ordens de serviço, distribuição de atividades, execução técnica por aplicativo, registros de evidência e ferramentas de consulta e gestão.

O sistema relaciona cada equipamento a identificadores como patrimônio/FUEL e QR Code, estabelecimento, unidade, setor e local. A agenda considera ciclos, histórico, criticidade, equipes e dias de trabalho. As ordens registram a solicitação e seu andamento. O aplicativo técnico oferece rotas e checklists para registrar a execução em campo.

O objetivo é facilitar a consulta ao que foi programado, ao que foi registrado como executado e às evidências disponíveis. O sistema apoia a fiscalização e a tomada de decisão; não substitui a avaliação técnica, o ateste do fiscal nem os procedimentos administrativos.

### Capacidades e limites que precisam aparecer corretamente

| Tema | O que as fontes permitem dizer | Limite para o vídeo |
|---|---|---|
| Frota e agenda | Há cadastro por equipamento e planejamento de serviços preventivos, com agenda e distribuição de tarefas. | Não afirmar números atuais da frota nem índices de cumprimento sem uma fonte atual validada. |
| Ordens e equipes | O sistema registra solicitações, local, prioridade, equipamento quando aplicável, equipe e status. As regras automáticas da agenda organizam prioridades das equipes; o administrador pode fazer atribuições manuais. | Mostrar o fluxo real da demonstração. Não prometer despacho automático para todo tipo de ordem. |
| Aplicativo | O projeto contém rota do dia, checklists, QR Code, fotos, GPS e assinatura quando aplicável. | A homologação em aparelhos reais e por perfil ainda é necessária. Apresentar como fluxo demonstrativo. |
| Relatórios e PMOC | Há relatórios e prévias em PDF no projeto. O ETP prevê relatórios mensais e PMOC; a documentação do produto registra pendências de homologação do fechamento final assinado. | Mostrar somente tela ou arquivo identificado. Não chamar prévia de documento final homologado. |
| Financeiro | Há cadastro de preços e estimativa de valor da O.S.; o ETP descreve medição mensal como objetivo do processo. | O sistema não realiza liquidação nem pagamento bancário. A validação e o pagamento continuam no fluxo administrativo. |
| IA | Há leitura assistida de imagem de solicitação para sugerir o preenchimento de campos, sujeita à configuração do provedor. | Um usuário deve revisar os dados. Alertas de vencimento de NR e análise de reincidência são ideias de evolução, não capacidades a anunciar como atuais. |
| Assinafy | Existe código de integração para encaminhar documentos e acompanhar eventos de assinatura. | O fluxo depende de credenciais, dados do assinante e homologação institucional. Não alegar assinatura concluída, validade ou funcionamento em produção sem comprovação. |

## Roteiro sugerido para o vídeo

### 1. O desafio

**Narração:** “A manutenção de climatização envolve muitos equipamentos, locais, equipes e tipos de serviço. Quando solicitações, agendas, registros de execução, evidências e informações de custo ficam em lugares diferentes, acompanhar pendências e reconstruir o histórico pode exigir consultas manuais.”

**Imagem:** abrir com a foto aérea do Hospital Universitário de Londrina; depois, imagens de equipamentos e áreas do campus. Use o ETP para explicar o contexto da manutenção hospitalar, sem afirmar que a instituição atualmente perde registros ou sofre falhas específicas não comprovadas.

### 2. Visão geral do PMOCSYS

**Narração:** “O PMOCSYS está sendo desenvolvido para reunir a operação e o acompanhamento da manutenção em uma plataforma web e móvel. O cadastro dos equipamentos, o planejamento, as ordens de serviço, as equipes e os registros de campo passam a fazer parte de um mesmo fluxo de informação para o HU/UEL e o AEHU.”

**Imagem:** mostrar a tela de visão geral e a navegação web; em seguida, alternar com o aplicativo. Identificar a apresentação como demonstração do sistema.

### 3. Controle operacional

**Narração:** “Cada equipamento pode ser consultado por identificação patrimonial ou QR Code, unidade, setor e local. A gestão acompanha planos e registros preventivos e também ordens corretivas e serviços especializados, como dutos, exaustão, pressão e qualidade do ar. O status ajuda a localizar o que está em aberto, em andamento ou concluído.”

**Imagem:** demonstrar cadastro de equipamento, agenda, uma O.S. e seus status. Evitar exibir dados pessoais ou registros reais identificáveis.

### 4. Rotas e equipes

**Narração:** “A agenda organiza atividades por dia e considera regras de serviço, capacidade e disponibilidade das equipes. A rota do aplicativo apresenta ao técnico os atendimentos previstos e as informações necessárias para executá-los. A gestão também pode atribuir equipes manualmente conforme a necessidade operacional.”

**Imagem:** percorrer agenda, regra de distribuição e rota diária no aplicativo. Mostrar equipes e atribuições conforme a demonstração real; não inserir percentuais de produtividade ou economia sem dados comprovados.

### 5. Auditoria e evidências

**Narração:** “Durante a execução, o fluxo móvel pode registrar checklist, medições, observações, fotos, data e hora, localização e identificação do responsável do setor, incluindo assinatura quando aplicável. Esses dados ajudam a consultar o histórico do equipamento e verificar quais evidências estão disponíveis para cada serviço.”

**Imagem:** mostrar um checklist e exemplos de fotos e registros. Usar dados demonstrativos ou anonimizados. Informar que os requisitos variam por tipo de serviço e que o aplicativo ainda requer homologação operacional.

### 6. Relatórios e PMOC

**Narração:** “Os relatórios permitem consultar os registros por período, equipamento, local, tipo e situação. O projeto também contempla documentos de acompanhamento mensal e fichas por equipamento, reunindo intervenções e evidências disponíveis para apoiar planejamento, fiscalização e prestação de contas. O documento final deve ser revisado pelo responsável técnico.”

**Imagem:** mostrar a tela de relatórios e uma prévia PDF disponível. Se o documento for uma amostra, identificá-lo como prévia ou demonstração. Não declarar que o fechamento final está homologado ou assinado em produção.

### 7. Pagamentos

**Narração:** “As informações de serviços concluídos e os preços cadastrados podem apoiar a conferência e a preparação da medição mensal. O ETP descreve esse objetivo no fluxo contratual. A validação do fiscal, o ateste, a documentação fiscal e o pagamento permanecem sob responsabilidade dos setores competentes; o PMOCSYS não efetua pagamento bancário automaticamente.”

**Imagem:** mostrar apenas preços, valores estimados ou demonstrativo disponível na versão apresentada. Diferenciar valor estimado de medição aprovada e de pagamento realizado.

### 8. Inteligência artificial

**Narração:** “A versão documentada inclui leitura assistida de imagens de solicitações para sugerir campos do cadastro. A sugestão precisa ser conferida e corrigida pelo usuário antes de ser utilizada. A inteligência artificial funciona como apoio; a análise técnica e a decisão continuam com os responsáveis.”

**Imagem:** mostrar o envio de uma solicitação de demonstração, os campos sugeridos e a etapa de revisão. Não anunciar alertas de NR, previsão de falhas ou recomendação de substituição como funções atuais.

### 9. Assinafy

**Narração:** “O projeto prevê integração com o Assinafy para encaminhar documentos ao fluxo de assinatura eletrônica e acompanhar seus eventos. A disponibilidade depende da configuração das credenciais, dos dados do responsável e da homologação institucional. O responsável deve revisar o documento antes de enviá-lo.”

**Imagem:** apresentar somente a tela ou fluxo disponível em ambiente demonstrativo. Não afirmar que todo PMOC já é assinado automaticamente ou que a integração está ativa em produção sem confirmação.

### 10. Benefícios para o campus e encerramento

**Narração:** “Ao organizar equipamentos, atividades, equipes e registros em um fluxo consultável, o PMOCSYS pode apoiar uma gestão mais visível e rastreável da manutenção. A plataforma oferece informação para acompanhar pendências, consultar o histórico e subsidiar decisões. Manter o planejamento preventivo e registrar cada serviço é parte importante do cuidado contínuo com a infraestrutura.”

**Imagem:** retomar a foto do hospital, mostrar brevemente o painel e encerrar com a marca PMOCSYS e a frase: “Organização, rastreabilidade e informação para apoiar a gestão da manutenção.”

## Direção visual e uso das imagens

- Priorizar a foto institucional em `apps/web/assets/hospital-universitario-londrina-atual.png`, confirmando autorização de uso antes de publicar.
- `apps/pmoc_app/assets/dashboard/checklists.png`, `machines.png` e `reports.png` são ilustrações da tela inicial do aplicativo; identificá-las como ilustrações, não como fotografias de equipes em serviço.
- `apps/web/assets/overview-hospital.png` e `overview-hospital-remote.png` são imagens ilustrativas do conceito de climatização. Não apresentá-las como fotografia documental do HU nem usar textos incorporados nelas como informação oficial.
- Capturar telas atuais do web e do aplicativo para o vídeo. As páginas existentes incluem `dashboard.html`, `equipamentos.html`, `agenda.html`, `ordens-servico-mockup.html`, `relatorios.html`, `pagamentos.html` e `pmoc.html` em `apps/web/`.
- Ocultar nomes, telefones, e-mails, credenciais, códigos patrimoniais reais e qualquer dado sensível nas capturas.
- Usar música institucional discreta, legendas em português, ritmo sereno e transições simples. Priorizar clareza e leitura das telas.

## Prompt pronto para o NotebookLM

> Crie um vídeo institucional em português brasileiro, de 4 a 6 minutos, para apresentar o PMOCSYS à direção do campus e aos gestores de infraestrutura do HU/UEL e do AEHU. Use este documento, o ETP, as fontes atuais do projeto, as imagens institucionais e as capturas de tela anexadas. Siga as dez partes do roteiro na ordem: desafio; visão geral; controle operacional; rotas e equipes; auditoria e evidências; relatórios e PMOC; pagamentos; inteligência artificial; Assinafy; benefícios e encerramento. Mantenha tom profissional, acessível e objetivo. Diferencie requisitos do ETP de recursos implementados e homologados. Não invente métricas, resultados, números de equipamentos, economia, conformidade legal ou funcionalidades. Não afirme que o sistema liquida pagamentos, que toda assinatura está ativa em produção ou que fluxos ainda não homologados estão concluídos. Trate a IA como apoio sujeito à revisão humana. Use as capturas como demonstração do sistema e identifique prévias e ilustrações corretamente. Termine destacando organização, rastreabilidade, visibilidade das atividades e apoio à decisão.

## Fontes do projeto para anexar ao NotebookLM

1. `docs/contratos/originais/ETP_Climatizacao_HU_Ar_Condicionado.docx` — fonte do contexto e dos resultados pretendidos na contratação.
2. `docs/contratos/markdown/ETP_Climatizacao_HU_Ar_Condicionado.md` — versão textual do ETP para consulta e busca.
3. `docs/visao-geral-para-apresentacao.md` — resumo de funcionalidades e dependências.
4. `prd.md` e `docs/estado-atual.md` — escopo, estado observado e limites conhecidos.
5. `docs/regras-agenda-operacional.md` — regras de equipes e agenda.
6. Capturas atuais das telas e imagens institucionais citadas na seção anterior.

**Observação de produção:** os números, metas e especificações do ETP são requisitos/estimativas do documento de contratação, não indicadores de resultado já alcançado. Priorizar telas e registros demonstrativos anonimizados; confirmar com a gestão qualquer informação institucional que não esteja explícita nas fontes.

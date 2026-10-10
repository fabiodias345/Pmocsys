# PRD — PMOCSYS

Atualizado em 29/09/2026 a partir do código e dos documentos deste repositório.
“Implementado” significa presente no código; não significa homologado em produção
nem confirma que todas as migrações foram aplicadas no banco local.

Este documento descreve o produto que está sendo construído agora: um sistema web
para administrar a frota e a agenda, uma API para centralizar as regras e um APK
para registrar a execução em campo. O sistema substitui o fluxo operacional do
legado, mas não migra nem altera o legado automaticamente.

Use estes estados ao ler as tabelas:

- **Implementado**: existe código e há teste ou evidência local correspondente
- **Parcial**: existe código, mas falta integração, regra, migração ou homologação
- **Planejado**: requisito definido, sem entrega funcional nesta versão
- **Não iniciado**: ainda não há implementação identificável

## 1. Objetivo e contexto

Centralizar cadastro, planejamento, acompanhamento e comprovação dos serviços de
climatização hospitalar. Reduzir trabalho manual, visitas duplicadas e perda de
histórico; preparar medição financeira baseada em execução comprovada.

O PMOCSYS possui banco, autenticação, interface e implantação independentes do legado
Apps Script. Legado e contratos são referências de negócio, não dependências de execução.
O escopo inicial atende HU e AEHU.
A carga de referência documentada contém 786 equipamentos HU e 91 AEHU, total de 877.
Esses números não representam uma contagem ao vivo.

## 2. Usuários e permissões

| Perfil | Responsabilidade |
|---|---|
| Administrador geral (`admin`) | Administração técnica, financeira e usuários administrativos em toda a empresa |
| Administrador técnico (`admin_technical`) | Administração operacional exclusiva do HU: frota, agenda, equipes e ordens do HU |
| Administrador financeiro (`admin_financial`) | Administração financeira exclusiva do AEHU: preços, pagamentos e relatórios do AEHU |
| Técnico e auxiliar | Cadastro/composição de equipes; execução por checklist no APK |

O login web admite os três perfis administrativos. O administrador técnico opera
somente o estabelecimento HU. O administrador financeiro opera somente o
estabelecimento AEHU. O administrador geral pode administrar os dois estabelecimentos e os
usuários da empresa.

A API deve verificar perfil, empresa, estabelecimento e propriedade dos dados em
cada consulta e alteração. A interface também deve ocultar menus fora do escopo
do perfil. A homologação completa dessas restrições ainda está pendente.

## 3. Escopo e estado atual

| Área | Presente no código | Limite atual |
|---|---|---|
| Autenticação | Registro, login, token e restrição do login web | Segurança completa ainda precisa de homologação |
| Frota | Consulta, inclusão, edição, FUEL, QR cadastral, marca, modelo, série, capacidade, setor e criticidade | Leitura física do QR funciona no APK; falta homologação em aparelho e operação real |
| Estabelecimentos | HU/AEHU, filtros e vínculo com unidade/cliente | O código interno do AEHU é `AEHU`; o isolamento precisa ser validado em todos os fluxos |
| Contratada | Empresa, contrato, local de execução e responsáveis técnicos/assinante | Emissão de PMOC assinado pendente |
| Agenda | Reserva mensal, geração diária, modos, redistribuição, conclusão e limpeza | Conclusão web ainda sem evidências obrigatórias |
| Equipes | Papéis, capacidade, técnicos, auxiliares, composição e certificações | Rotas individuais de técnicos incompletas; prontidão não bloqueia agenda |
| Usuários | Listagem e criação de administradores com perfil e contato | Ciclo completo de gestão de contas não demonstrado |
| Ordens | Cadastro, edição, exclusão, solicitante, local, prioridade, equipe obrigatória, conclusão pelo fluxo de rota e precificação | Homologação completa do ciclo e do despacho ainda pendente |
| IA | Botão web, colagem de print, envio ao backend e preenchimento para revisão humana | Depende de `DEEPSEEK_API_KEY`, modelo compatível e validação externa |
| Clima | Consulta Open-Meteo, cache e tolerância a falha | Bloqueia somente a etapa externa da condensadora; não reprograma automaticamente todos os serviços |
| Pagamentos | Tela de preços e valor estimado da OS | Não liquida pagamentos nem emite cobrança |
| APK/evidências | Login do técnico, rota do dia, checklist dinâmico, leitura de QR Code, fotos, GPS, assinatura quando aplicável e sincronização com o ledger (API `/app/*` + app Flutter) | Falta homologação em aparelho real; qualidade do ar ainda depende do retorno laboratorial |
| Relatórios/integrações | Direção de produto documentada | PMOC/PDF final, Meta/WhatsApp e auditoria completa pendentes |

## 4. Requisitos funcionais

### RF-01 — Cadastro e navegação

- Manter navegação superior e seleção de estabelecimento nas telas operacionais.
- Separar marca e modelo, mantendo criticidade e setor visíveis na frota.
- Associar equipamento à unidade e ao estabelecimento, preservando identificadores.
- Separar dados contratuais e responsáveis dos usuários de acesso.
- Importar frota com destino explícito por script, sem misturar HU e AEHU.

### RF-02 — Periodicidade preventiva

| Serviço | Criticidade | Intervalo atual |
|---|---|---|
| Limpeza de filtro | Todas | 30 dias |
| Higienização | ALTA | 90 dias |
| Higienização | MEDIA | 180 dias |
| Higienização | BAIXA ou ausente | 365 dias |

Os intervalos acima sucedem a proposta inicial do ADR 0006.
O ciclo mensal de planejamento não transforma intervalos em dias em meses de calendário.
A conclusão registrada fornece a base para o próximo ciclo.

### Periodicidade da qualidade do ar interior

A avaliação de qualidade do ar interior (QAI) segue a criticidade sanitária do
ambiente, e não a criticidade cadastrada do equipamento:

| Área | Periodicidade de QAI |
|---|---|
| Áreas críticas: UTI, Centro Cirúrgico (CC), Central de Material e Esterilização (CME) e isolamento | Quadrimestral |
| Áreas semicríticas: enfermarias, emergência e laboratórios | Semestral |
| Áreas não críticas ou administrativas | Não obrigatória |

“Não obrigatória” significa que a rotina não gera avaliação periódica automática.
Uma solicitação contratual, sanitária ou da Comissão de Controle de Infecção
Hospitalar (CCIH) ainda pode abrir uma O.S. de QAI para qualquer área.

QAI permanece como O.S. especializada, fora da reserva automática da agenda
preventiva. A periodicidade orienta a triagem e a programação administrativa; ela
ainda não é calculada automaticamente pelo motor da agenda.

### RF-03 — Planejamento e equipes

- Reservar higienizações devidas pelos dias úteis restantes do mês, dentro da capacidade.
- Gerar a fatia diária sob demanda, priorizando atraso, criticidade e agrupamento por setor.
- HU: equipes com papel `filter` executam filtros primeiro; a equipe
  `hygienization` executa higienizações; a equipe `corrective` pode apoiar a
  higienização quando não há corretiva aberta no estabelecimento.
- AEHU: a equipe `general` executa higienizações mensais primeiro e filtros
  depois. O nome exibido pode ser “Equipe AEHU — Fixa”, não “Equipe 4”.
- Estimativas atuais: filtro 9,6 minutos e higienização 90 minutos; capacidade padrão
  de 480 minutos por equipe. Configuração individual das durações permanece pendente.
- Permitir modo diário automático, filtro, higienização ou desativado. O modo é enviado
  na geração, vale para a data selecionada e não é persistido como configuração.
- Redistribuir tarefas incompatíveis para equipes capazes do estabelecimento; rolar
  excedente para dia útil posterior, preservando o serviço.
- Excluir fins de semana, feriados calculados e bloqueios manuais por empresa.
  Carnaval e Corpus Christi são bloqueios operacionais atuais do código; este PRD
  não estabelece sua classificação jurídica/local.
- Exibir motivo do bloqueio e rejeitar geração em data indisponível.

### RF-04 — Duplicidade, apoio e histórico

- Higienização reservada ou concluída no mês suprime o filtro do equipamento nesse mês.
- Sem histórico, manter elegibilidade do filtro até existir reserva de higienização.
- Regenerar agenda não deve duplicar tarefas abertas ou reservas mensais.
- Alertar quando demanda AEHU exceder capacidade; apoio HU depende de aprovação administrativa.
- Permitir excluir tarefa aberta, limpar um dia ou toda a agenda aberta.
- Preservar serviços concluídos. Conclusão web registra data, mas não constitui liberação
  de faturamento comprovado conforme os requisitos futuros de evidências.
- Geração automática às 08h e alerta antecipado em um dia ainda não são entregas atuais.

### RF-05 — Condensadora e condição climática

- A limpeza da condensadora é uma etapa preventiva anual vinculada ao mesmo ciclo
  da evaporadora. Ela pode ocorrer em data diferente e não gera uma segunda linha
  cobravel para o mesmo ciclo.
- A agenda consulta a previsão Open-Meteo; chuva prevista ou probabilidade igual
  ou superior a 50% impede a execução da etapa externa naquele dia.
- A higienização da evaporadora e demais serviços internos continuam elegíveis.
- Dutos, movimentação, exaustão, cortina de ar, pressão e QAI permanecem no
  fluxo de O.S.; não entram na reserva preventiva automática. A QAI usa a
  periodicidade por criticidade da área definida na seção RF-02.

### RF-06 — Ordens e preços

- Separar preventivas em `agenda_services` das solicitações em `service_orders`.
- Além de corretiva, a implementação aceita duto, exaustão, cortina de ar, pressão,
  qualidade do ar e movimentação. O administrador escolhe a equipe manualmente; o
  tipo da O.S. continua separado da equipe e define o checklist.
- Exigir número, descrição, local, tipo faturável e preço ativo ao criar OS.
- Registrar preço unitário e calcular estimativa pela quantidade na criação.
- Restringir edição de preços ao financeiro e administrador geral.
- A criação da O.S. exige equipe ativa do mesmo estabelecimento. O sistema não
  atribui automaticamente a corretiva à Equipe 3; a equipe escolhida fica
  vinculada à ordem e à rota do APK.
- Cadastro de preço não equivale a medição aprovada, cobrança ou pagamento realizado.
- Qualidade do ar pode gerar um link seguro para o laboratório (`POST
  /app/air-quality/lab-link`); o recebimento e a validação do laudo permanecem fora
  desta entrega.

### RF-07 — Pessoas e certificações

- Cadastrar técnicos e auxiliares, vincular composição e registrar certificados.
- Exibir situação de NR10, NR11, NR12 e NR35. São controles cadastrais do produto,
  não declaração de conformidade legal.
- A prontidão exibida exige técnico, auxiliar e NR10/NR35 informadas e não vencidas
  para ambos. O motor atual não utiliza essa prontidão para bloquear agendamento.
- Corrigir o despacho de `/technicians/:id` e certificações: existem handlers, mas o
  roteador principal atual só encaminha `/technicians` sem identificador.

### RF-08 — IA e clima

- A leitura assistida de imagens de solicitações preenche campos para revisão humana e não
  deve inventar valores.
- Integração atual usa configuração `DEEPSEEK_API_KEY` e `DEEPSEEK_VISION_MODEL`;
  compatibilidade do modelo e processamento externo ainda precisam de homologação.
- Apoio à triagem, identificação de reincidências no histórico dos equipamentos e resumo
  de pendências de auditoria são possibilidades futuras, a avaliar somente após a coleta
  de dados reais de campo suficientes.
- Essas aplicações devem apresentar sugestões para revisão humana; não aprovam evidências,
  não liberam faturamento e não decidem substituições. Regras determinísticas continuam
  responsáveis pelas decisões operacionais.
- Clima é informativo e pode retornar sem dados quando indisponível.

### RF-09 — Execução comprovada

Para concluir e tornar faturável um serviço no fluxo definitivo, exigir:

1. Leitura e conferência do QR Code do equipamento na rota do APK.
2. Foto inicial.
3. Execução do serviço.
4. Foto final com equipamento funcionando.
5. Checklist preenchido.
6. Assinatura do responsável.

Sem qualquer evidência, manter pendente/em andamento e impedir cobrança.
Impedir cobrança duplicada por equipamento, serviço e competência.
O APK já autentica o técnico, carrega a rota do dia, lê e confere o QR Code,
executa o checklist com fotos, GPS e assinatura quando aplicável e sincroniza a
conclusão para o ledger via `/app/sync`. A fila offline persistente continua
planejada; uma falha de rede mantém a tentativa pendente no fluxo atual, mas não
representa ainda uma fila local completa.

## 5. Arquitetura e requisitos não funcionais

- API HTTP Node.js/CommonJS em `apps/api`; HTML/CSS/JavaScript em `apps/web`.
- Regras compartilhadas em `packages/shared`; PostgreSQL e migrações SQL versionadas.
- Docker Compose para banco local; implantação reproduzível em Linux como objetivo.
- Interface web com navegação lateral responsiva compartilhada; a Visão geral preserva
  o banner hospitalar e concentra os estados das O.S. em uma faixa de indicadores.
- Dashboard local: `http://localhost:4173/dashboard.html`.
- VPS: [PMOCSYS](https://pmoc.vps11788.panel.icontainer.site/dashboard.html). Em
  29/09/2026, o VPS ainda exibe o layout anterior; publicar a atualização visual permanece
  pendente.
- API padrão 3003, configurável por `PORT`; servidor web em 4173.
- Segredos fora do Git e logs sem credenciais.
- Validar entradas, propriedade por empresa, permissões, transações e idempotência.
- Limite documental vigente de 350 linhas por arquivo novo/editado; há arquivos
  preexistentes acima desse limite, registrados como dívida técnica.
- Testes focados nas regras afetadas e smoke HTTP antes de publicar alterações.
- Backup/restauração, observabilidade, auditoria e homologação de produção pendentes.

## 6. Critérios de aceite

| ID | Resultado esperado | Validação |
|---|---|---|
| CA-01 | Regenerar data não duplica serviços | Testes de agenda e scheduler |
| CA-02 | Higienização suprime filtro concorrente no mês | Testes de agenda e scheduler |
| CA-03 | Capacidade, papéis e modos respeitados | Testes de agenda e scheduler |
| CA-04 | Bloqueios impedem geração e são pulados na rolagem | Testes de feriados e agenda |
| CA-05 | Limpeza preserva concluídos | Testes de agenda e homologação real |
| CA-06 | Falha do clima não interrompe o planejamento interno; chuva bloqueia somente a etapa externa | Testes de clima; integração externa pendente |
| CA-07 | Perfil acessa apenas funções/dados autorizados | Homologação HTTP por perfil/empresa pendente |
| CA-08 | OS exige preço ativo e mantém valor registrado | Teste integrado de OS/preços pendente |
| CA-09 | Pessoas/composição/certificações funcionam ponta a ponta | Corrigir rotas e homologar |
| CA-10 | Sem evidências não há faturamento | Pendente da fase APK/faturamento |

Passar em testes controlados não comprova banco de produção, migrações aplicadas,
integrações externas ou todas as telas.
Indicadores desejados: tarefas duplicadas, preventivas atrasadas, capacidade não atendida,
execuções com evidências completas e divergências de cobrança. Metas numéricas e
instrumentação ainda não foram definidas.

## 7. Próximas entregas e riscos conhecidos

1. Homologar migrações, permissões, pessoas, ordens/preços e telas do conjunto atual.
2. Homologar rotas de técnicos, prontidão, conclusão e despacho manual das O.S.
3. Revisar isolamento do clima: a consulta da cidade usa a primeira unidade ativa sem
   filtrar empresa; não representa localização confiável em operação multiempresa.
4. Organizar migrações: dois arquivos têm prefixo `016`; identificar por nome completo
   e revisar o versionamento antes de automatizar sua aplicação.
5. Configurar/homologar IA e cadastrar a composição real das equipes.
6. Homologar o APK com leitura de QR Code, GPS, assinatura e sincronização em aparelho real.
7. Implementar medição/faturamento rastreável, relatórios PMOC e auditoria.
8. Avaliar automação de agenda, regras de chuva e Meta/WhatsApp separadamente.

Não inclui nesta entrega implantação em produção, migração automática do legado,
pagamentos bancários, certificação legal ou homologação produtiva do aplicativo
técnico. O APK de execução já existe em versão de desenvolvimento.

## 8. Fontes e manutenção

- [README](README.md): entrada e execução.
- [Projeto](MAIN/PROJECT.md): visão e arquitetura.
- [Resumo](resumo.md): acompanhamento operacional.
- [ADR 0006](docs/adr/0006-planejamento-operacional.md): evidências e intenção inicial.
- [ADR 0007](docs/adr/0007-agenda-operacional.md): evolução da agenda.
- [Regras da agenda](docs/regras-agenda-operacional.md): decisões e propostas.
- [Contratos](docs/contratos/README.md): fontes contratuais.
- Implementação: `apps/api/src`, `apps/web`, `packages/shared/src` e
  `database/migrations`, incluindo migração 018 de serviços faturáveis.

Atualizar o PRD junto de mudanças de escopo, comportamento ou estado da entrega.
Manter README/resumo coerentes e registrar decisões arquiteturais nas ADRs.
Propostas antigas não se tornam aprovadas apenas por terem código: diferenças e
pendências permanecem explícitas até validação do responsável pelo produto.

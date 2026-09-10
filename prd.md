# PRD — PMOCSYS

Atualizado em 06/09/2026 a partir do código e dos documentos deste repositório.
“Implementado” significa presente no código; não significa homologado em produção
nem confirma que todas as migrações foram aplicadas no banco local.

## 1. Objetivo e contexto

Centralizar cadastro, planejamento, acompanhamento e comprovação dos serviços de
climatização hospitalar. Reduzir trabalho manual, visitas duplicadas e perda de
histórico; preparar medição financeira baseada em execução comprovada.

O PMOCSYS possui banco, autenticação, interface e implantação independentes do legado
Apps Script. Legado e contratos são referências de negócio, não dependências de execução.
O escopo inicial atende HU e HE, também identificado como AEHU/HE-HU nos documentos.
A carga de referência documentada contém 786 equipamentos HU e 91 HE, total de 877.
Esses números não representam uma contagem ao vivo.

## 2. Usuários e permissões

| Perfil | Responsabilidade |
|---|---|
| Administrador geral (`admin`) | Administração técnica, financeira e usuários administrativos |
| Administrador técnico (`admin_technical`) | Frota, agenda, equipes e ordens; demais acessos conforme a rota |
| Administrador financeiro (`admin_financial`) | Acesso web financeiro e tabela de preços |
| Técnico e auxiliar | Cadastro/composição de equipes; execução pelo APK ainda pendente |

O login web admite os três perfis administrativos. A API deve verificar permissões e
propriedade dos dados, além de ocultar menus. Preservar separação por empresa e
estabelecimento em consultas e alterações. A homologação completa por perfil é pendente.

## 3. Escopo e estado atual

| Área | Presente no código | Limite atual |
|---|---|---|
| Autenticação | Registro, login, token e restrição do login web | Segurança completa ainda precisa de homologação |
| Frota | Consulta, inclusão, edição, FUEL, QR cadastral, marca, modelo, série, capacidade, setor e criticidade | Leitura física do QR não implementada |
| Estabelecimentos | HU/HE, filtros e vínculo com unidade/cliente | Isolamento precisa ser validado em todos os fluxos |
| Contratada | Empresa, contrato, local de execução e responsáveis técnicos/assinante | Emissão de PMOC assinado pendente |
| Agenda | Reserva mensal, geração diária, modos, redistribuição, conclusão e limpeza | Conclusão web ainda sem evidências obrigatórias |
| Equipes | Papéis, capacidade, técnicos, auxiliares, composição e certificações | Rotas individuais de técnicos incompletas; prontidão não bloqueia agenda |
| Usuários | Listagem e criação de administradores com perfil e contato | Ciclo completo de gestão de contas não demonstrado |
| Ordens | Cadastro/listagem, solicitante, local, prioridade, atribuição e precificação | Edição, encerramento e despacho completos não demonstrados |
| IA | Leitura assistida de imagem de solicitação | Depende de configuração e validação externa |
| Clima | Consulta informativa Open-Meteo, cache e tolerância a falha | Não reprograma nem bloqueia por chuva |
| Pagamentos | Tela de preços e valor estimado da OS | Não liquida pagamentos nem emite cobrança |
| APK/evidências | Login do técnico, rota do dia, checklist dinâmico com foto e sincronização com o ledger (API `/app/*` + app Flutter) | QR Code, GPS e assinatura pendentes |
| Relatórios/integrações | Direção de produto documentada | PMOC/PDF final, Meta/WhatsApp e auditoria completa pendentes |

## 4. Requisitos funcionais

### RF-01 — Cadastro e navegação

- Manter navegação superior e seleção de estabelecimento nas telas operacionais.
- Separar marca e modelo, mantendo criticidade e setor visíveis na frota.
- Associar equipamento à unidade e ao estabelecimento, preservando identificadores.
- Separar dados contratuais e responsáveis dos usuários de acesso.
- Importar frota com destino explícito por script, sem misturar HU e HE.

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

### RF-03 — Planejamento e equipes

- Reservar higienizações devidas pelos dias úteis restantes do mês, dentro da capacidade.
- Gerar a fatia diária sob demanda, priorizando atraso, criticidade e agrupamento por setor.
- Equipes 1–2/HU: filtro primeiro; higienização excedente no final útil do mês.
- Equipe 3/HU: higienização. Equipe 4/HU: corretiva; higienização quando livre de corretivas.
- Equipe 4/AEHU: higienizações mensais primeiro, filtros depois.
- Estimativas atuais: filtro 9,6 minutos e higienização 90 minutos; capacidade padrão
  de 480 minutos por equipe. Configuração individual das durações permanece pendente.
- Permitir modo diário automático, filtro, higienização ou desativado. O modo é enviado
  na geração, vale para a data selecionada e não é persistido como configuração.
- Redistribuir tarefas incompatíveis para equipes capazes do estabelecimento; rolar
  excedente para dia útil posterior, preservando o serviço.
- Excluir fins de semana, datas do calendário automático e bloqueios manuais por empresa.
  Carnaval e Corpus Christi são bloqueios operacionais atuais do código; este PRD
  não estabelece sua classificação jurídica/local.
- Exibir motivo do bloqueio e rejeitar geração em data indisponível.

### RF-04 — Duplicidade, apoio e histórico

- Higienização reservada ou concluída no mês suprime o filtro do equipamento nesse mês.
- Sem histórico, manter elegibilidade do filtro até existir reserva de higienização.
- Regenerar agenda não deve duplicar tarefas abertas ou reservas mensais.
- Alertar quando demanda HE exceder capacidade; apoio HU depende de aprovação administrativa.
- Permitir excluir tarefa aberta, limpar um dia ou toda a agenda aberta.
- Preservar serviços concluídos. Conclusão web registra data, mas não constitui liberação
  de faturamento comprovado conforme os requisitos futuros de evidências.
- Geração automática às 08h e alerta antecipado em um dia ainda não são entregas atuais.

### RF-05 — Condensadora e condição climática

- A limpeza da condensadora é preventiva, independente e anual, com visita separada.
- A agenda consulta a previsão Open-Meteo; chuva prevista ou probabilidade igual ou superior a 50% impede a geração da visita externa naquele dia.
- A higienização da evaporadora e demais serviços internos continuam elegíveis.
- Dutos, movimentação e exaustão permanecem no fluxo de O.S.; pressão e QAI dependem dos prazos contratuais e não são planejados automaticamente.

### RF-05 — Ordens e preços

- Separar preventivas em `agenda_services` das solicitações em `service_orders`.
- Além de corretiva, a implementação aceita duto, exaustão, pressão, qualidade do ar e
  movimentação, ampliando a exclusividade corretiva originalmente descrita no ADR 0007.
- Exigir número, descrição, local, tipo faturável e preço ativo ao criar OS.
- Registrar preço unitário e calcular estimativa pela quantidade na criação.
- Restringir edição de preços ao financeiro e administrador geral.
- A abertura de corretiva tenta atribuir a equipe corretiva e reprogramar suas
  higienizações abertas. Falhas do gatilho são toleradas no cadastro atual; consistência
  e recuperação precisam de validação operacional.
- Cadastro de preço não equivale a medição aprovada, cobrança ou pagamento realizado.

### RF-06 — Pessoas e certificações

- Cadastrar técnicos e auxiliares, vincular composição e registrar certificados.
- Exibir situação de NR10, NR11, NR12 e NR35. São controles cadastrais do produto,
  não declaração de conformidade legal.
- A prontidão exibida exige técnico, auxiliar e NR10/NR35 informadas e não vencidas
  para ambos. O motor atual não utiliza essa prontidão para bloquear agendamento.
- Corrigir o despacho de `/technicians/:id` e certificações: existem handlers, mas o
  roteador principal atual só encaminha `/technicians` sem identificador.

### RF-07 — IA e clima

- Leitura assistida deve preencher a solicitação para revisão humana, sem inventar campos.
- Integração atual usa configuração `DEEPSEEK_API_KEY` e `DEEPSEEK_VISION_MODEL`;
  compatibilidade do modelo e processamento externo ainda precisam de homologação.
- Clima é informativo e pode retornar sem dados quando indisponível.
- IA não aprova evidências, não libera faturamento e não substitui o motor determinístico.

### RF-08 — Execução comprovada (planejada)

Para concluir e tornar faturável um serviço no fluxo definitivo, exigir:

1. Leitura do QR Code do equipamento.
2. Foto inicial.
3. Execução do serviço.
4. Foto final com equipamento funcionando.
5. Checklist preenchido.
6. Assinatura do responsável.

Sem qualquer evidência, manter pendente/em andamento e impedir cobrança.
Impedir cobrança duplicada por equipamento, serviço e competência.
O APK já autentica o técnico, carrega a rota do dia, executa o checklist
(com foto) e sincroniza a conclusão para o ledger via `/app/sync`;
QR Code, GPS e assinatura ainda pendentes de implementação.

## 5. Arquitetura e requisitos não funcionais

- API HTTP Node.js/CommonJS em `apps/api`; HTML/CSS/JavaScript em `apps/web`.
- Regras compartilhadas em `packages/shared`; PostgreSQL e migrações SQL versionadas.
- Docker Compose para banco local; implantação reproduzível em Linux como objetivo.
- API padrão 3000; telas atuais apontam para 3003; servidor web em 4173.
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
| CA-06 | Falha do clima não interrompe planejamento | Testes de clima; integração externa pendente |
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
2. Resolver rotas de técnicos, prontidão e consistência do gatilho corretivo.
3. Revisar isolamento do clima: a consulta da cidade usa a primeira unidade ativa sem
   filtrar empresa; não representa localização confiável em operação multiempresa.
4. Organizar migrações: dois arquivos têm prefixo `016`; identificar por nome completo
   e revisar o versionamento antes de automatizar sua aplicação.
5. Configurar/homologar IA e cadastrar a composição real das equipes.
6. Completar APK: QR Code, GPS e assinatura digital; homologar em aparelho real.
7. Implementar medição/faturamento rastreável, relatórios PMOC e auditoria.
8. Avaliar automação de agenda, regras de chuva e Meta/WhatsApp separadamente.

Não inclui nesta entrega implantação em produção, migração automática do legado,
pagamentos bancários, certificação legal ou entrega do aplicativo técnico.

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

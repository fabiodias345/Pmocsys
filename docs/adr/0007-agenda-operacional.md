# ADR 0007: Agenda operacional (gerador di&aacute;rio de limpeza)

> Atualização em 06/09/2026: migração 018 e API ampliam `service_orders` para
> corretiva, duto, exaustão, pressão, qualidade do ar e movimentação. A exclusividade
> corretiva abaixo é histórica. Preventivas seguem em `agenda_services`.
> Preços não constituem faturamento completo; ver [PRD](../../prd.md).

- Status: aceito

## Atualização operacional consolidada

A distribuição oficial utiliza quatro equipes: Equipe 1 para filtros no HU,
Equipe 2 para higienização no HU, Equipe 3 para corretivas no HU e Equipe 4 para
filtros, higienização e corretivas no AEHU, com apoio eventual ao HU.

A limpeza anual da condensadora é um serviço preventivo independente, em visita
separada da higienização da evaporadora. Chuva bloqueia somente essa visita externa.
Dutos, movimentação e exaustão seguem como O.S.; pressão e QAI não entram no
planejador automático desta fase.
- Data: 2026-09-03

## Contexto

A opera&ccedil;&atilde;o preventiva precisa de um roteiro di&aacute;rio sem duplicar servi&ccedil;os. Esta ADR implementa o motor de agenda e mant&eacute;m o APK (QR Code, fotos, checklist e assinatura) para fase futura.

## Servi&ccedil;os e periodicidade

| Servi&ccedil;o | Escopo | Periodicidade |
|---|---|---|
| Limpeza de filtro | Todas as m&aacute;quinas | 30 dias |
| Higieniza&ccedil;&atilde;o | Criticidade ALTA | 90 dias |
| Higieniza&ccedil;&atilde;o | Criticidade MEDIA | 180 dias |
| Higieniza&ccedil;&atilde;o | Criticidade BAIXA | 365 dias |

Equipamentos sem criticidade s&atilde;o tratados como BAIXA na agenda (higieniza&ccedil;&atilde;o anual); a classifica&ccedil;&atilde;o administrativa apenas ajusta a periodicidade.

## Decis&otilde;es

- Gera&ccedil;&atilde;o sob demanda para dias &uacute;teis.
- Fechamento pela tela web; `completed_at` baseia o pr&oacute;ximo ciclo.
- Capacidade configur&aacute;vel por equipe: filtro 9,6 min (meta de 100 filtros/dia
  no HU: 50 por equipe de filtro com jornada de 480 min) e higieniza&ccedil;&atilde;o 90 min.
- Quatro equipes operacionais, com a Equipe 4 baseada no AEHU, cada uma com papel (`role`):
  - `filter` (Equipes 1 e 2): limpeza de filtro primeiro; s&oacute; fazem higieniza&ccedil;&atilde;o quando n&atilde;o sobrar filtro no estabelecimento (excedente da reserva mensal vai para elas nos &uacute;ltimos dias &uacute;teis do m&ecirc;s).
  - `hygienization` (Equipe 3): apenas higieniza&ccedil;&atilde;o.
  - `corrective` (Equipe 4): corretiva; entra na agenda preventiva (higieniza&ccedil;&atilde;o) apenas quando n&atilde;o houver ordem corretiva aberta no estabelecimento.
  - `general` (Equipe 4 do AEHU): limpeza + higieniza&ccedil;&atilde;o em fases (higieniza&ccedil;&otilde;es do m&ecirc;s primeiro; limpezas de filtro depois).
- &Iacute;ndice &uacute;nico parcial impede duas tarefas abertas para a mesma m&aacute;quina e tipo.
- Limpeza da agenda pelo admin: remover uma ordem (DELETE `/agenda/services/:id`) ou limpar um dia / a agenda inteira (DELETE `/agenda?date=` ou sem data). Servi&ccedil;os conclu&iacute;dos n&atilde;o s&atilde;o removidos (hist&oacute;rico para faturamento).
- Modo da equipe no dia (se&ccedil;&atilde;o 9 do doc de regras): o admin envia `modes: {teamId: auto|filter|hygienization|disabled}` no POST `/agenda/generate`. O modo vale s&oacute; para a data informada e n&atilde;o &eacute; persistido. Antes de reservar, o motor reequilibra as ordens do dia cuja equipe n&atilde;o pode executar o tipo (absor&ccedil;&atilde;o por equipe ativa capaz ou rolagem para o pr&oacute;ximo dia &uacute;til, sem duplicar); a reserva mensal e os filtros do dia respeitam o bloqueio da data.
- Alerta sugere apoio do HU quando a demanda AEHU exceder o limite configurado; a transfer&ecirc;ncia depende de aprova&ccedil;&atilde;o administrativa.
- Motor determin&iacute;stico prioriza atraso e criticidade, agrupando por setor e respeitando a capacidade.
- Planejamento mensal (m&oacute;dulo `planner.js` puro): na 1&ordf; gera&ccedil;&atilde;o do m&ecirc;s o motor reserva as higieniza&ccedil;&otilde;es devidas do m&ecirc;s inteiro (vencidas, vencendo no m&ecirc;s ou sem hist&oacute;rico), espalhando pelos dias &uacute;teis dentro da capacidade di&aacute;ria de cada equipe (ex.: 5 higieniza&ccedil;&otilde;es/dia com 90 min e jornada de 480 min). O dia a dia executa a fatia agendada; regenerar a mesma data n&atilde;o duplica (contexto p&oacute;s-reserva + `ON CONFLICT DO NOTHING`).
- Anti-duplica&ccedil;&atilde;o mensal por m&aacute;quina: m&aacute;quina reservada para higieniza&ccedil;&atilde;o no m&ecirc;s (ou j&aacute; higienizada nele) fica fora das limpezas de filtro — 1 visita e 1 servi&ccedil;o por m&ecirc;s.
- M&aacute;quina sem hist&oacute;rico mant&eacute;m o filtro mensal at&eacute; a 1&ordf; higieniza&ccedil;&atilde;o ser agendada (o filtro s&oacute; &eacute; suprimido no m&ecirc;s em que a higieniza&ccedil;&atilde;o entra na reserva).
- Estabelecimento com equipe `general` (HE): enquanto houver higieniza&ccedil;&atilde;o aberta no m&ecirc;s, o dia fica dedicado a ela; as limpezas de filtro s&oacute; entram depois que a fase mensal termina.
- Reserva em dois n&iacute;veis (HU): as equipes de higieniza&ccedil;&atilde;o (3 e 4 quando livre) recebem as higieniza&ccedil;&otilde;es do m&ecirc;s primeiro; o excedente vai para as equipes `filter` (1&ndash;2) apenas nos &uacute;ltimos dias &uacute;teis do m&ecirc;s, quando a fase de filtro terminou. O dia de filtro desconta os minutos j&aacute; reservados de cada equipe para n&atilde;o estourar a jornada.
- Alerta de apoio ao HE dispara quando a reserva mensal n&atilde;o comporta as higieniza&ccedil;&otilde;es devidas (overflow por estabelecimento), sugerindo a equipe do HU cujo papel cobre o servi&ccedil;o; a transfer&ecirc;ncia depende de aprova&ccedil;&atilde;o administrativa.
- Dias n&atilde;o &uacute;teis (se&ccedil;&atilde;o 10 das regras): feriados nacionais s&atilde;o calculados em c&oacute;digo puro (`packages/shared/src/holidays.js` — fixos + m&oacute;veis via P&aacute;scoa) e bloqueios manuais por empresa ficam na tabela `non_working_days` (migra&ccedil;&atilde;o 016). O motor pulam essas datas na valida&ccedil;&atilde;o de gera&ccedil;&atilde;o, na reserva mensal (`workingDaysFrom`) e na rolagem (`nextWorkingDayKey`); GET `/agenda` devolve `blocked` com o motivo para a tela; CRUD em `/agenda/non-working` gerencia os bloqueios manuais.

## Modelo de dados

- `teams`: equipe, estabelecimento, capacidade e papel (`general`, `filter`, `hygienization`, `corrective`).
- `agenda_services`: servi&ccedil;os preventivos, com equipe, situa&ccedil;&atilde;o e datas de execu&ccedil;&atilde;o.
- `agenda_alerts`: alertas de apoio entre estabelecimentos.
- `service_orders`: exclusivamente para manuten&ccedil;&atilde;o corretiva.
- Gatilho de prioridade corretiva (`corrective-trigger.js`): ao cadastrar uma O.S. corretiva (`POST /service-orders` com `serviceType: 'corrective'`), ela &eacute; atribu&iacute;da &agrave; equipe `corrective` do estabelecimento (preenche `team_name`) e as higieniza&ccedil;&otilde;es preventivas abertas dessa equipe s&atilde;o canceladas **na hora** (ficam `planned` sem equipe no pr&oacute;ximo dia &uacute;til, voltando &agrave; fila de reserva) — sem esperar regenerar a agenda. Quando a &uacute;ltima corretiva fecha, a equipe volta a ser eleg&iacute;vel na pr&oacute;xima gera&ccedil;&atilde;o.

## Consequ&ecirc;ncias

- A agenda cria base audit&aacute;vel para o faturamento por servi&ccedil;o conclu&iacute;do.
- O APK complementar&aacute; a execu&ccedil;&atilde;o com QR Code, fotos, checklist e assinatura.

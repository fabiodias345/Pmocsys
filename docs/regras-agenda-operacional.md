# Regras da agenda operacional

> Documento de consenso antes de qualquer mudan&ccedil;a no motor. As decis&otilde;es
> marcadas como **[proposta]** ainda precisam da sua confirma&ccedil;&atilde;o.

## 1. Servi&ccedil;os e periodicidade

| Servi&ccedil;o | Escopo | Periodicidade |
|---|---|---|
| Limpeza de filtro | Todas as m&aacute;quinas | 30 dias (1&times; por m&ecirc;s) |
| Higieniza&ccedil;&atilde;o (condensadora + evaporadora) | Criticidade ALTA | a cada 3 meses |
| Higieniza&ccedil;&atilde;o | Criticidade MEDIA | a cada 6 meses |
| Higieniza&ccedil;&atilde;o | Criticidade BAIXA | a cada 12 meses |

- M&aacute;quina sem criticidade &eacute; tratada como BAIXA (higieniza&ccedil;&atilde;o anual).
- **[proposta]** Dura&ccedil;&atilde;o dos servi&ccedil;os: configur&aacute;vel por equipe (admin ajusta na tela,
  sem c&oacute;digo). Padr&otilde;es atuais: limpeza de filtro 9,6 min e higieniza&ccedil;&atilde;o 90 min.
  Os 9,6 min de filtro refletem a meta de **100 filtros/dia no HU** (50 por equipe
  de filtro com jornada de 480 min) aprovada pelo admin; a higieniza&ccedil;&atilde;o de 90 min
  &eacute; estimativa e n&atilde;o uma verdade absoluta &mdash; o admin corrige pelo valor real.

## 2. Anti-duplica&ccedil;&atilde;o (nunca pagar 2&times; pelo mesmo servi&ccedil;o)

- No m&ecirc;s em que a m&aacute;quina **tem higieniza&ccedil;&atilde;o** (agendada ou j&aacute; feita), a limpeza
  de filtro dela &eacute; dispensada **naquele m&ecirc;s** &mdash; 1 visita e 1 servi&ccedil;o por m&ecirc;s.
- **[proposta]** M&aacute;quina **sem hist&oacute;rico** (nunca higienizada no sistema): o filtro
  mensal continua normal at&eacute; a higieniza&ccedil;&atilde;o dela ser agendada. No m&ecirc;s em que a
  higieniza&ccedil;&atilde;o for agendada ou feita, o filtro &eacute; dispensado. Isso garante que as
  equipes 1&ndash;2 tenham limpeza de filtro para fazer todos os meses desde o in&iacute;cio.
- Motivo da proposta: com todas as 877 m&aacute;quinas sem hist&oacute;rico, suspender o filtro
  at&eacute; a 1&ordf; higieniza&ccedil;&atilde;o deixaria as equipes 1&ndash;2 sem trabalho de filtro por
  meses, contrariando o papel delas.

## 3. Equipes

| Equipe | Estabelecimento | Papel | Regra |
|---|---|---|---|
| 1 | HU | filter | **Limpeza de filtro primeiro**; higieniza&ccedil;&atilde;o apenas quando n&atilde;o sobrar filtro a fazer no HU (excedente da reserva mensal, nos &uacute;ltimos dias &uacute;teis do m&ecirc;s) |
| 2 | HU | filter | Idem equipe 1 |
| 3 | HU | hygienization | **S&oacute; higieniza&ccedil;&atilde;o** |
| 4 | HU | corrective | **Exclusiva de manuten&ccedil;&atilde;o corretiva**; higieniza&ccedil;&atilde;o apenas se n&atilde;o houver corretiva aberta; nunca limpeza de filtro |
| 5 | HE | general | Faz tudo no HE, em **fases**: 1&ordm; as higieniza&ccedil;&otilde;es do m&ecirc;s, 2&ordm; as limpezas de filtro |

- Equipe 4 entra na higieniza&ccedil;&atilde;o apenas quando n&atilde;o houver **nenhuma**
  ordem corretiva aberta no hospital naquele dia (n&atilde;o basta n&atilde;o ter corretiva dela).
- **Gatilho de prioridade (em tempo real):** quando entra uma O.S. corretiva
  (ex.: ar do centro cir&uacute;rgico para), ela &eacute; atribu&iacute;da &agrave; Equipe 4 e as
  higieniza&ccedil;&otilde;es abertas dela s&atilde;o canceladas **na hora** — as m&aacute;quinas voltam
  &agrave; fila (pr&oacute;ximo dia &uacute;til, sem equipe) e s&atilde;o redistribu&iacute;das na pr&oacute;xima
  gera&ccedil;&atilde;o (Equipe 3 primeiro, backup nas equipes 1&ndash;2 nos &uacute;ltimos dias &uacute;teis).
  N&atilde;o &eacute; preciso regenerar a agenda; ao fechar a &uacute;ltima corretiva, a Equipe 4
  volta a ser eleg&iacute;vel automaticamente.

## 4. Planejamento mensal (reserva das higieniza&ccedil;&otilde;es do m&ecirc;s)

- Na primeira gera&ccedil;&atilde;o do m&ecirc;s (idealmente no 1&ordm; dia &uacute;til), o motor planeja o m&ecirc;s
  inteiro: calcula **todas** as m&aacute;quinas que ter&atilde;o higieniza&ccedil;&atilde;o naquele m&ecirc;s
  (vencidas, vencendo no m&ecirc;s ou sem hist&oacute;rico priorizadas) e agenda todas elas de
  uma vez, distribu&iacute;das pelos dias &uacute;teis respeitando a capacidade de cada equipe
  (ex.: ~5 higieniza&ccedil;&otilde;es/dia por equipe com 90 min e jornada de 480 min).
- M&aacute;quina reservada para higieniza&ccedil;&atilde;o no m&ecirc;s fica **fora das limpezas de filtro**
  durante o m&ecirc;s inteiro &mdash; o plano j&aacute; nasce sem o filtro dela.
- **Reserva em dois n&iacute;veis:** primeiro as equipes de higieniza&ccedil;&atilde;o (3 e 4 quando
  livre) recebem as higieniza&ccedil;&otilde;es do m&ecirc;s; o que n&atilde;o couber vai para as equipes
  de filtro (1&ndash;2) **apenas nos &uacute;ltimos dias &uacute;teis do m&ecirc;s** &mdash; quando a fase de
  filtro j&aacute; terminou. Assim as equipes 1&ndash;2 ajudam na higieniza&ccedil;&atilde;o sem abandonar
  o filtro, e a capacidade anual fecha (filtro ~780/m&ecirc;s com folga; higieniza&ccedil;&atilde;o
  ~184/m&ecirc;s no HU coberta por 3 + 1&ndash;2 na folga).
- No dia a dia, o t&eacute;cnico executa apenas a **fatia do dia** j&aacute; planejada.
- Higieniza&ccedil;&atilde;o n&atilde;o executada no dia planejado permanece aberta e entra na rotina
  dos pr&oacute;ximos dias (rolagem natural), sem duplicar.
- Regenerar a gera&ccedil;&atilde;o do m&ecirc;s n&atilde;o duplica servi&ccedil;os j&aacute; planejados (mesma m&aacute;quina + servi&ccedil;o).

## 5. Fases no HE (equipe general)

- Enquanto existir higieniza&ccedil;&atilde;o do m&ecirc;s pendente, o dia &eacute; dedicado &agrave; higieniza&ccedil;&atilde;o.
- As limpezas de filtro s&oacute; entram depois que a fase de higieniza&ccedil;&atilde;o do m&ecirc;s termina.
- O t&eacute;cnico nunca faz limpeza + higieniza&ccedil;&atilde;o da mesma m&aacute;quina no mesmo dia.

## 6. Prioridade do motor

1. Atraso (mais vencido primeiro)
2. Criticidade (ALTA &gt; MEDIA &gt; BAIXA)
3. Setor (agrupar por local, menos caminhada)
4. Capacidade da equipe (n&atilde;o estourar o dia)
5. Apenas dias &uacute;teis

## 7. Apoio ao HE

- Quando a demanda do HE n&atilde;o couber na equipe 5, o sistema avisa o admin
  (idealmente **1 dia antes**) e sugere qual equipe do HU ajuda.
- A sugest&atilde;o respeita o papel da equipe: equipes 1&ndash;2 s&oacute; s&atilde;o sugeridas para
  limpeza de filtro, equipe 3 para higieniza&ccedil;&atilde;o e equipe 4 apenas com corretiva livre.
- A transfer&ecirc;ncia s&oacute; acontece ap&oacute;s aprova&ccedil;&atilde;o do admin.

## 8. Controle do admin

- O admin pode remover uma ordem, limpar um dia ou limpar a agenda inteira.
- Servi&ccedil;os conclu&iacute;dos nunca s&atilde;o apagados (hist&oacute;rico para faturamento).
- Conclu&iacute;do pela tela web marca a data da &uacute;ltima execu&ccedil;&atilde;o, base do pr&oacute;ximo ciclo.

## 9. Modo da equipe no dia (override manual do admin)

**Decis&otilde;es confirmadas:** o modo vale apenas para a data selecionada na hora de
gerar e **n&atilde;o &eacute; persistido** &mdash; ao recarregar a p&aacute;gina ou trocar de data, tudo
volta a Autom&aacute;tico. Equipe desativada: os servi&ccedil;os do dia s&atilde;o redistribu&iacute;dos
&agrave;s equipes ativas do mesmo hospital que aceitam o tipo naquele dia (pela
capacidade) e o que n&atilde;o couber rola para o pr&oacute;ximo dia &uacute;til.

Quando surge imprevisto (equipe ausente por doen&ccedil;a/atraso) ou o admin decide
priorizar um tipo de servi&ccedil;o num dia (ex.: todo mundo na higieniza&ccedil;&atilde;o para zerar
a fase do m&ecirc;s), o admin define o modo de cada equipe para a **data selecionada** e
roda o **Gerar agenda** de novo. A tela ganha 1 controle por equipe (sem mudar o
layout da aba), cada um com 4 op&ccedil;&otilde;es:

| Modo | Efeito naquele dia |
|---|---|
| **Autom&aacute;tico** (padr&atilde;o, sempre dispon&iacute;vel) | O motor segue o papel da equipe (se&ccedil;&atilde;o 3) |
| **Filtro** | A equipe s&oacute; recebe limpeza de filtro, mesmo que o papel dela seja outro |
| **Higieniza&ccedil;&atilde;o** | A equipe s&oacute; recebe higieniza&ccedil;&atilde;o, mesmo que o papel dela seja outro |
| **Desativado** | A equipe n&atilde;o trabalha naquele dia (capacidade 0) |

Como o motor usa os modos ao gerar/regenerar o dia:

1. O modo vale para a data selecionada na tela (Hoje / Amanh&atilde; / data espec&iacute;fica).
   Cada data tem os pr&oacute;prios modos; as demais datas seguem Autom&aacute;tico.
2. Equipe **Desativada** entra com capacidade 0: os servi&ccedil;os que estavam
   programados para ela naquele dia s&atilde;o redistribu&iacute;dos &agrave;s equipes ativas do
   mesmo hospital que aceitam o tipo naquele dia (segundo o modo de cada uma),
   dos mais atrasados primeiro.
3. O que n&atilde;o couber na capacidade do dia **n&atilde;o se perde nem duplica**: fica
   aberto e rola para o pr&oacute;ximo dia &uacute;til (rolagem natural). Se faltar equipe no
   HE no dia, vale o alerta de apoio (se&ccedil;&atilde;o 7).
4. Anti-duplica&ccedil;&atilde;o continua valendo: regenerar nunca cria 2&ordf; ordem da mesma
   m&aacute;quina/servi&ccedil;o no mesmo m&ecirc;s.

## 10. Dias n&atilde;o &uacute;teis (feriados e bloqueios)

- Feriados **nacionais** s&atilde;o calculados automaticamente pelo motor
  (fixos + m&oacute;veis via P&aacute;scoa: Carnaval, Sexta-feira Santa e Corpus
  Christi) e valem para todas as empresas. N&atilde;o h&aacute; agenda, reserva nem
  rolagem para essas datas &mdash; o motor as pula como se fossem fim de semana.
- Feriados **municipais**, pontos facultativos e bloqueios pontuais (ex.:
  hospital fechado por reforma) s&atilde;o cadastrados pelo admin em **Dias n&atilde;o
  &uacute;teis** na aba Agenda operacional (bot&atilde;o ao lado de Gerar agenda).
- O GET da agenda devolve `blocked` quando a data consultada &eacute; feriado ou
  bloqueio manual (com motivo), para a tela avisar em vez de mostrar uma
  agenda vazia confusa. Tentar gerar em data n&atilde;o &uacute;til retorna erro
  `date_not_available`.
- A rolagem natural e o pr&oacute;ximo dia &uacute;til (Hoje/Amanh&atilde; da tela) tamb&eacute;m
  pulam feriados e bloqueios, n&atilde;o apenas fins de semana.

---

### Pend&ecirc;ncias de confirma&ccedil;&atilde;o

- [ ] Dura&ccedil;&atilde;o configur&aacute;vel por equipe (ou valores fixos reais informados por voc&ecirc;)
- [ ] M&aacute;quina sem hist&oacute;rico mant&eacute;m filtro mensal at&eacute; a 1&ordf; higieniza&ccedil;&atilde;o ser agendada
- [ ] Equipe 4 entra na higieniza&ccedil;&atilde;o apenas com nenhuma corretiva aberta no hospital
- [ ] Alerta de apoio ao HE com 1 dia de anteced&ecirc;ncia
- [ ] Confirmar o planejamento mensal (se&ccedil;&atilde;o 4): 1&ordf; gera&ccedil;&atilde;o do m&ecirc;s agenda o m&ecirc;s inteiro
- [x] Modo da equipe no dia (se&ccedil;&atilde;o 9): s&oacute; para a data da gera&ccedil;&atilde;o, n&atilde;o persistido, redistribui e rola o excedente
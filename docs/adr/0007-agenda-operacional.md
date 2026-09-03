# ADR 0007: Agenda operacional (gerador di&aacute;rio de limpeza)

- Status: aceito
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

Equipamentos sem criticidade entram na agenda de filtro; a higieniza&ccedil;&atilde;o fica bloqueada at&eacute; a classifica&ccedil;&atilde;o administrativa.

## Decis&otilde;es

- Gera&ccedil;&atilde;o sob demanda para dias &uacute;teis.
- Fechamento pela tela web; `completed_at` baseia o pr&oacute;ximo ciclo.
- Capacidade configur&aacute;vel por equipe: filtro 20 min e higieniza&ccedil;&atilde;o 90 min.
- Equipes 1&ndash;4 no HU e Equipe 5 no HE/HU.
- &Iacute;ndice &uacute;nico parcial impede duas tarefas abertas para a mesma m&aacute;quina e tipo.
- Alerta sugere apoio do HU quando a demanda HE/HU exceder o limite configurado; a transfer&ecirc;ncia depende de aprova&ccedil;&atilde;o administrativa.
- Motor determin&iacute;stico prioriza atraso e criticidade, agrupando por setor e respeitando a capacidade.

## Modelo de dados

- `teams`: equipe, estabelecimento e capacidade.
- `agenda_services`: servi&ccedil;os preventivos, com equipe, situa&ccedil;&atilde;o e datas de execu&ccedil;&atilde;o.
- `agenda_alerts`: alertas de apoio entre estabelecimentos.
- `service_orders`: exclusivamente para manuten&ccedil;&atilde;o corretiva.

## Consequ&ecirc;ncias

- A agenda cria base audit&aacute;vel para o faturamento por servi&ccedil;o conclu&iacute;do.
- O APK complementar&aacute; a execu&ccedil;&atilde;o com QR Code, fotos, checklist e assinatura.
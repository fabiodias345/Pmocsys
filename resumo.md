# PMOCSYS &mdash; Resumo do projeto

> Referência atual: [PRD de 06/09/2026](prd.md), incluindo equipes/certificações,
> perfis administrativos, clima e preços. Preços não equivalem a faturamento completo.
> Contagem da frota e disponibilidade do banco abaixo são registros anteriores,
> não verificações ao vivo. Limites de homologação constam no PRD.

## Localiza&ccedil;&atilde;o

- Projeto: `D:\Desenvolver\Ar_Condicionado`
- GitHub: `https://github.com/fabiodias345/Pmocsys`

## Estado atual

- Funda&ccedil;&atilde;o do projeto, dom&iacute;nio inicial e autentica&ccedil;&atilde;o conclu&iacute;dos.
- PostgreSQL local ativo em `localhost:5434`.
- Login conectado &agrave; API e painel inicial dispon&iacute;vel.
- Cadastro de equipamentos implementado, com 877 equipamentos cadastrados.
- Ordens de servi&ccedil;o corretivas, agenda operacional e cadastro da contratada implementados.
- Cadastro da empresa inclui contrato, respons&aacute;vel t&eacute;cnico e engenheiro assinante do PMOC.

## Agenda operacional

- Gerador determin&iacute;stico de limpeza de filtro e higieniza&ccedil;&atilde;o por criticidade, com **planejamento mensal**: a 1&ordf; gera&ccedil;&atilde;o do m&ecirc;s reserva todas as higieniza&ccedil;&otilde;es devidas (espalhadas pelos dias &uacute;teis na capacidade de cada equipe) e o dia a dia executa a fatia, sem duplicar.
- Pap&eacute;is por equipe: Equipes 1 e 2 limpeza de filtro primeiro e higieniza&ccedil;&atilde;o no excedente (últimos dias &uacute;teis do m&ecirc;s, quando n&atilde;o sobrar filtro), Equipe 3 s&oacute; higieniza&ccedil;&atilde;o, Equipe 4 corretiva (higieniza&ccedil;&atilde;o quando sem corretiva aberta) e Equipe 5 do HE faz tudo em fases (higieniza&ccedil;&otilde;es do m&ecirc;s primeiro, filtros depois).
- `agenda_services` atende servi&ccedil;os preventivos; `service_orders` permanece exclusiva para corretivas.
- Equipamentos sem criticidade s&atilde;o tratados como BAIXA (higieniza&ccedil;&atilde;o anual).
- Anti-duplica&ccedil;&atilde;o: m&aacute;quina com higieniza&ccedil;&atilde;o reservada/feita no m&ecirc;s n&atilde;o recebe limpeza de filtro (1 servi&ccedil;o por m&ecirc;s); sem hist&oacute;rico mant&eacute;m o filtro at&eacute; a 1&ordf; higieniza&ccedil;&atilde;o ser agendada.
- Alerta de apoio ao HE quando a reserva mensal n&atilde;o comporta as higieniza&ccedil;&otilde;es devidas, com aprova&ccedil;&atilde;o do admin para transferir.
- Admin pode limpar a agenda (remover uma ordem, um dia ou tudo) pela tela, preservando o hist&oacute;rico de conclu&iacute;dos.
- Modo da equipe no dia (s&oacute; para a data da gera&ccedil;&atilde;o, n&atilde;o persistido): Autom&aacute;tico segue o papel; Filtro/Higieniza&ccedil;&atilde;o for&ccedil;am o tipo; Desativado tira a equipe do dia. As ordens da equipe desativada s&atilde;o redistribu&iacute;das &agrave;s equipes ativas capazes ou roladas para o pr&oacute;ximo dia &uacute;til, sem duplicar.
- Dias n&atilde;o &uacute;teis: feriados nacionais calculados em c&oacute;digo (fixos + m&oacute;veis via P&aacute;scoa) e bloqueios manuais por empresa (tabela `non_working_days`, gest&atilde;o em **Dias n&atilde;o &uacute;teis** na aba Agenda). Motor, reserva mensal e rolagem pulam essas datas; a tela avisa o motivo quando a data consultada n&atilde;o &eacute; &uacute;til.

## Pr&oacute;ximos passos

- Configurar a chave da IA para leitura assistida da solicita&ccedil;&atilde;o de servi&ccedil;o.
- Cadastrar t&eacute;cnicos nas equipes.
- Fase APK em andamento: login do t&eacute;cnico, rota do dia, checklist din&acirc;mico com foto e sincroniza&ccedil;&atilde;o com o ledger implementados; falta QR Code, GPS e assinatura antes da conclus&atilde;o.
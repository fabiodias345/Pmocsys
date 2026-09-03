# PMOCSYS &mdash; Resumo do projeto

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

- Gerador determin&iacute;stico de limpeza de filtro e higieniza&ccedil;&atilde;o por criticidade.
- Equipes HU e HE/HU, capacidade por equipe e alerta de apoio configur&aacute;vel.
- `agenda_services` atende servi&ccedil;os preventivos; `service_orders` permanece exclusiva para corretivas.

## Pr&oacute;ximos passos

- Configurar a chave da IA para leitura assistida da solicita&ccedil;&atilde;o de servi&ccedil;o.
- Classificar equipamentos sem criticidade e cadastrar t&eacute;cnicos nas equipes.
- Fase APK: QR Code, fotos, checklist e assinatura antes da conclus&atilde;o.
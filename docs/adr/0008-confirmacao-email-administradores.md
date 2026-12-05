# ADR 0008: Confirmação de e-mail dos administradores

- Status: aceito
- Data: 2026-09-06

## Contexto

O cadastro administrativo deve ser associado a um endereço institucional da UEL e não
pode liberar acesso somente com base no endereço informado no formulário.

## Decisão

O cadastro administrativo aceita apenas endereços com domínio exato `@uel.br`. A conta
permanece inativa até a confirmação. O sistema emite um token de uso único, armazena seu
hash e aplica validade de 24 horas. A confirmação marca `email_verified_at` e ativa a
conta; o login bloqueia contas sem e-mail verificado.

O envio usa Gmail API com OAuth 2.0. Um administrador conecta a conta institucional e o
token de renovação é armazenado criptografado.

## Consequências

O fluxo depende das migrações `019_confirmacao_email.sql` e `034_gmail_oauth.sql`, da
configuração OAuth e do reenvio para contas ainda inativas. Falhas de envio não devem
equivaler à confirmação do endereço.

## Estado atual

O fluxo está implementado; sua disponibilidade de envio depende da configuração Gmail.
Consulte [configuração do Gmail](../gmail-oauth.md) e [estado atual](../estado-atual.md).

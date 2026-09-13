# ADR 0008: Confirma??o de e-mail dos administradores

- Status: aceito
- Data: 2026-09-06

## Contexto

O acesso administrativo deve ser associado a um endere?o institucional da UEL e n?o
pode ser liberado apenas porque algu?m informou um e-mail no formul?rio.

## Decis?o

O cadastro aceita somente e-mails com dom?nio exato `@uel.br`. A conta nasce inativa,
recebe um token aleat?rio armazenado apenas em hash e v?lido por 24 horas. O endpoint
`GET /auth/verify-email?token=...` consome o token uma ?nica vez, marca
`email_verified_at` e ativa a conta. O login retorna `email_not_verified` enquanto a
confirma??o n?o ocorrer.

O envio utiliza Gmail API com OAuth 2.0. Somente um Admin pode conectar a conta
institucional; o token de renovação é armazenado criptografado e pode ser renovado.

## Consequ?ncias

As migrações `database/migrations/019_confirmacao_email.sql` e
`database/migrations/034_gmail_oauth.sql` são obrigatórias. O reenvio da confirmação
está disponível para contas administrativas inativas.

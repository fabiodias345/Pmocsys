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

O envio usa Resend quando `RESEND_API_KEY` est? configurada. Em desenvolvimento sem
essa chave, o link ? impresso no terminal e retornado pela cria??o administrativa para
permitir teste local sem simular um provedor externo.

## Consequ?ncias

A migra??o `database/migrations/019_confirmacao_email.sql` ? obrigat?ria. Recupera??o de
senha, reenvio de confirma??o e uma tela dedicada de confirma??o permanecem pendentes.

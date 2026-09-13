# Gmail institucional

O PMOCSYS usa a conta autorizada pelo administrador para enviar confirmações e, posteriormente, PDFs. O Resend não é utilizado.

No arquivo `.env`, copie `client_id` e `client_secret` do JSON OAuth baixado no Google Cloud para `GMAIL_CLIENT_ID` e `GMAIL_CLIENT_SECRET`.

Crie uma chave local de 32 bytes em Base64 e salve somente em `GMAIL_TOKEN_ENCRYPTION_KEY`. Ela protege o token de renovação armazenado no banco:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Depois de reiniciar os containers, entre como Admin, abra Administradores e use **Conectar Gmail institucional**. Autorize `refrihu@uel.br`. O token de renovação fica criptografado e o segredo OAuth não é versionado.

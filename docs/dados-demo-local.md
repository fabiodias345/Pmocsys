# Dados fictícios para demonstração

Os registros descritos aqui são fictícios e servem apenas para apresentação e testes. As alterações de interface são feitas no ambiente local; publique na VPS somente após solicitação.

## Frota e equipes

O script `scripts/seed-demo-data.sql` prepara a empresa e os responsáveis fictícios, dois estabelecimentos (HU e AEHU), quatro equipes e 100 equipamentos. É idempotente e foi aplicado às bases local e de demonstração da VPS. Não execute em produção.

## Ordens de serviço locais

O script `scripts/seed-local-demo-service-orders.sql` cria dez O.S. fictícias (`DEMO-OS-2026-001` a `DEMO-OS-2026-010`), distribuídas entre HU e AEHU, com prioridades e situações variadas. A inserção é idempotente; os registros têm observações que os identificam como demonstração.

Execute no PowerShell, na raiz do repositório, com o PostgreSQL local iniciado:

```powershell
Get-Content -Raw scripts\seed-local-demo-service-orders.sql |
  docker exec -i ar_condicionado-postgres-1 sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'
```

Esse seed de O.S. é exclusivo do ambiente local; não o copie nem execute na VPS.

## Navegação e equipamentos

- **Operação:** Visão geral, Ordens de serviço, Agenda operacional e Avaliações de salas.
- **Gestão:** Relatórios, PMOC e Financeiro.
- **Configuração:** Documentos, Equipamentos, Equipes e Administrativo.

No desktop, os grupos do menu e as colunas da frota ficam dentro da largura disponível. Em telas pequenas, cada equipamento aparece em um cartão sem rolagem horizontal.

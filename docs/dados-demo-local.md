# Dados fictícios para demonstração

Os registros descritos aqui são fictícios e servem apenas para apresentação e testes. Os dados-base da frota existem no local e na VPS; os seeds de O.S. são específicos de cada ambiente.

## Frota e equipes

O script `scripts/seed-demo-data.sql` prepara a empresa e os responsáveis fictícios, dois estabelecimentos (HU e AEHU), quatro equipes e 100 equipamentos. É idempotente e foi aplicado às bases local e de demonstração da VPS. Não execute em produção.

Na VPS, os QR Codes da frota fictícia usam códigos curtos, como `HU001` e `AEHU001`.

## Ordens de serviço locais

O script `scripts/seed-local-demo-service-orders.sql` cria dez O.S. fictícias (`DEMO-OS-2026-001` a `DEMO-OS-2026-010`), distribuídas entre HU e AEHU, com prioridades e situações variadas. A inserção é idempotente; os registros têm observações que os identificam como demonstração.

Execute no PowerShell, na raiz do repositório, com o PostgreSQL local iniciado:

```powershell
Get-Content -Raw scripts\seed-local-demo-service-orders.sql |
  docker exec -i ar_condicionado-postgres-1 sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'
```

Esse seed de O.S. é exclusivo do ambiente local; não o copie nem execute na VPS.

## Ordens de serviço de demonstração na VPS

A VPS contém oito O.S. fictícias `TESTE-HU-OS-001` a `TESTE-HU-OS-008`, todas atribuídas à `DEMO - HU Equipe 3`. A ordem 001 está concluída; as demais estão pendentes. Tipos: corretiva (001 e 008), dutos (002), exaustão (003), pressão (004), qualidade do ar (005), movimentação (006) e cortina de ar (007). A consulta de demonstração em 08/10/2026 encontrou seis O.S. pendentes e duas concluídas.

As definições de checklist são cadastros separados das O.S. fake e permanecem na VPS se essas ordens forem removidas. Checklists ativos na empresa demo:

| Serviço | Itens |
|---|---:|
| Corretiva | 13 |
| Dutos | 6 |
| Exaustão | 12 |
| Movimentação | 9 |
| Pressão | 9 |
| Qualidade do ar | 13 |
| Limpeza da condensadora | 6 |
| Limpeza de filtros | 5 |
| Higienização | 6 |

## Navegação e equipamentos

- **Operação:** Visão geral, Ordens de serviço, Agenda operacional e Avaliações de salas.
- **Gestão:** Relatórios, PMOC e Financeiro.
- **Configuração:** Documentos, Equipamentos, Equipes e Administrativo.

No desktop, os grupos do menu e as colunas da frota ficam dentro da largura disponível. Em telas pequenas, cada equipamento aparece em um cartão sem rolagem horizontal.

# Decisões de arquitetura

ADRs (*Architecture Decision Records*) registram decisões arquiteturais, seu contexto e
consequências. Eles preservam o motivo de uma escolha; não substituem o PRD, o estado atual
ou as regras operacionais.

## Índice

| ADR | Assunto | Status |
| --- | --- | --- |
| [0001](0001-independencia-do-legado.md) | Independência do sistema legado | Aceito |
| [0002](0002-postgresql-e-docker.md) | PostgreSQL e Docker no desenvolvimento local | Aceito |
| [0003](0003-integracoes-futuras-isoladas.md) | Integrações externas isoladas | Parcialmente substituído |
| [0004](0004-modelo-inicial-do-dominio.md) | Modelo inicial do domínio | Aceito; escopo evoluído |
| [0005](0005-segregacao-estabelecimentos.md) | Segregação de acesso por estabelecimento | Aceito |
| [0006](0006-planejamento-operacional.md) | Planejamento operacional e execução rastreável | Parcialmente substituído |
| [0007](0007-agenda-operacional.md) | Planejamento preventivo e ordens de serviço | Aceito |
| [0008](0008-confirmacao-email-administradores.md) | Confirmação de e-mail administrativo | Aceito |

## Como manter

- Preserve um ADR como registro histórico da decisão tomada. Não reescreva o passado para
  fazer o documento parecer atual.
- Quando uma decisão mudar, crie o próximo número, explique a decisão nova e aponte o ADR
  substituído. Atualize o status e a ligação no índice.
- Atualize um ADR existente apenas para corrigir clareza, links ou registrar uma nota de
  estado atual; identifique a data da atualização quando ela alterar a interpretação.
- Mantenha valores, procedimentos e regras de operação mutáveis nos documentos operacionais
  correspondentes. ADRs devem registrar a escolha arquitetural e seus motivos.
- Confira o [estado atual](../estado-atual.md), o [PRD](../../prd.md) e as
  [regras da agenda](../regras-agenda-operacional.md) antes de tratar uma decisão como
  vigente.

## Novo ADR

Nomeie como `NNNN-titulo-curto.md` e inclua: título, status, data, contexto, decisão e
consequências. Inclua links para decisões substituídas e para a fonte operacional atual,
quando aplicável.

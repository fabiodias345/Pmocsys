# Estado atual da documentação e do produto

Atualizado em 19/09/2026. Este documento é o ponto rápido de conferência do
estado observado no código local; implementação presente não significa
homologação em produção.

## Entregue no código

- API Node.js, interface web e banco PostgreSQL com migrações versionadas.
- Frota segregada por estabelecimento, agenda preventiva, equipes, bloqueios de
  calendário, clima informativo e relatórios.
- Ordens de serviço de corretiva, duto, exaustão, cortina de ar, pressão,
  qualidade do ar e movimentação.
- Cadastro de O.S. com equipe escolhida manualmente; o tipo do serviço continua
  definindo o checklist e o tratamento operacional.
- Aplicativo Flutter com login, rota do dia, checklists dinâmicos, fotos, GPS,
  assinatura quando aplicável e sincronização idempotente com o ledger.
- Link seguro de coleta laboratorial para ordens de qualidade do ar.

## Ainda não homologado ou incompleto

- Homologação da leitura de QR Code no aplicativo em aparelho real.
- Recebimento e validação do laudo laboratorial de qualidade do ar.
- Emissão do PMOC final assinado, faturamento completo e bloqueio financeiro
  condicionado a todas as evidências.
- Homologação em aparelho real, por perfil, empresa e estabelecimento.
- Integrações externas, observabilidade de produção, backup e restauração.

## Documentos de referência

- [PRD](../prd.md): requisitos, limites e critérios de aceite.
- [Resumo operacional](../resumo.md): acompanhamento curto do projeto.
- [Regras da agenda](regras-agenda-operacional.md): geração, capacidade e
  redistribuição.
- [Fluxo de execução](checklist/fluxo-execucao.md): evidências e checklists do
  aplicativo.
- [ADR 0007](adr/0007-agenda-operacional.md): decisões da agenda vigente.

## Verificação mínima

Para alterações de documentação, conferir a codificação UTF-8 e executar:

```powershell
npm run check:ptbr
```

Para alterações de código relacionadas, executar apenas os testes afetados e
registrar no PRD ou no plano correspondente o que ainda não foi homologado.

# Estado atual da documentação e do produto

Atualizado em 29/09/2026. Este documento é o ponto rápido de conferência do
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
- Escopo administrativo separado: `admin_technical` opera o HU, `admin_financial`
  opera o AEHU e `admin` administra os dois estabelecimentos.
- Aplicativo Flutter com login, rota do dia, checklists dinâmicos, fotos, GPS,
  assinatura quando aplicável e sincronização idempotente com o ledger.
- Link seguro de coleta laboratorial para ordens de qualidade do ar.
- Interface web local com barra lateral compartilhada e responsiva. A Visão geral conserva
  o banner hospitalar e exibe os quatro estados das O.S. em uma única faixa de indicadores.
- Regra documental de QAI: quadrimestral em áreas críticas, semestral em áreas
  semicríticas e não obrigatória em áreas não críticas ou administrativas. O
  cálculo automático dessa periodicidade ainda não está implementado.

## Ainda não homologado ou incompleto

- Homologação da leitura de QR Code no aplicativo em aparelho real.
- Recebimento e validação do laudo laboratorial de qualidade do ar.
- Emissão do PMOC final assinado, faturamento completo e bloqueio financeiro
  condicionado a todas as evidências.
- Homologação em aparelho real, por perfil, empresa e estabelecimento.
- Integrações externas, observabilidade de produção, backup e restauração.

## Ambientes

- Local: `http://localhost:4173/dashboard.html`.
- VPS: [PMOCSYS](https://pmoc.vps11788.panel.icontainer.site/dashboard.html). Em
  29/09/2026, o VPS ainda apresenta o layout anterior; a publicação do layout atual está
  pendente. A implementação local não comprova a atualização dos containers de produção.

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

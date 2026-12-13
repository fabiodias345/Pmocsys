# Estado atual da documentação e do produto

Atualizado em 10/10/2026. Este documento é o ponto rápido de conferência do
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
- Dois perfis administrativos. O Administrador HU opera HU e AEHU. O Administrador AEHU usa conta própria vinculada ao AEHU. O antigo perfil Técnico HU não é aceito no login. Os dois perfis administrativos entram apenas na web. Técnicos de campo entram apenas no APK com o login da equipe.
- Aplicativo Flutter com login, rota do dia, checklists dinâmicos, fotos, GPS,
  assinatura quando aplicável e sincronização idempotente com o ledger.
- Link seguro de coleta laboratorial para ordens de qualidade do ar.
- Campanhas de qualidade do ar com salas por unidade, Equipe 5 temporária e QR
  permanente opcional por sala. O QR é único dentro da empresa, segue na rota
  offline do APK e preenche o campo QRCODE/Sala após confirmação. Migração `072`
  incluída no inicializador de migrações do Compose.
- Interface web local com barra lateral compartilhada e responsiva. A Visão geral conserva
  o banner hospitalar e exibe os quatro estados das O.S. em uma única faixa de indicadores.
- Regra documental de QAI: quadrimestral em áreas críticas, semestral em áreas
  semicríticas e não obrigatória em áreas não críticas ou administrativas. O
  cálculo automático dessa periodicidade ainda não está implementado.

- O APK persiste rotas, rascunhos e evidências no aparelho e sincroniza a fila com chave idempotente; a homologação offline em aparelho real continua pendente.
- A configuração Android do Gradle limita workers paralelos e reserva até 12 GB de heap para a compilação D8.
- A agenda inclui O.S. de dutos e exibe separadamente pendentes e concluídas na data selecionada.

## Ainda não homologado ou incompleto

- Homologação em aparelho real da leitura e digitação de QR para salas, incluindo
  uso offline e legibilidade das placas no ambiente.
- Recebimento e validação do laudo laboratorial de qualidade do ar.
- Emissão do PMOC final assinado, faturamento completo e bloqueio financeiro
  condicionado a todas as evidências.
- Homologação em aparelho real, por perfil, empresa e estabelecimento.
- Integrações externas, observabilidade de produção, backup e restauração.

## Ambientes

- Local: `http://localhost:4173/dashboard.html`; contém a revisão mais recente do menu, Equipamentos e agenda.
- VPS: a agenda atualizada e a correção da contagem de O.S. foram publicadas em 08/10/2026. O novo menu e o layout responsivo de Equipamentos continuam pendentes de publicação.
- VPS: [PMOCSYS](https://pmoc.vps11788.panel.icontainer.site/dashboard.html). A nova organização do menu e o layout responsivo da frota ainda não foram publicados.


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
## Atualização de 07/10/2026

- Menu local organizado em Operação, Gestão e Configuração; Equipamentos fica em Configuração.
- A tabela de equipamentos cabe na largura do desktop e vira cartões em telas pequenas.
- A documentação dos dados fictícios e os passos do seed local estão em [dados-demo-local.md](dados-demo-local.md).
- A revisão recente de navegação e equipamentos permanece local até autorização para publicar na VPS.

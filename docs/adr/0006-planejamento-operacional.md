# ADR 0006: planejamento operacional e execução rastreável

> Atualização em 06/09/2026: planejamento histórico parcialmente sucedido pelo
> [ADR 0007](0007-agenda-operacional.md) e pelo [PRD](../../prd.md).
> Agenda, clima, leitura assistida e preços já possuem código. Intervalos atuais:
> filtro 30 dias; higienização ALTA 90, MEDIA 180 e BAIXA/ausente 365 dias.
> APK e bloqueio financeiro por evidências seguem pendentes.

- Status: planejado
- Data: 2026-09-02

## Contexto

O PMOCSYS possui 877 equipamentos cadastrados: 786 no HU e 91 no AEHU. A próxima fase será desenvolvida em outra máquina e não será implementada neste ciclo.

## Diretrizes planejadas

- O administrador gera às 8h uma proposta diária de serviços.
- A proposta considera periodicidade, criticidade, histórico, setor e capacidade das equipes.
- A Equipe 4 permanece dedicada ao AEHU; apoio do HU exige aprovação administrativa.
- A Equipe 1 e 2 atendem limpeza de filtros por setores fixos; Equipe 3 atua em preventivas e Equipe 4 em corretivas.
- A mesma máquina não pode receber duas cobranças do mesmo tipo de serviço no mesmo ciclo mensal.
- A IA apenas recomenda prioridades, rotas e redistribuições; o administrador aprova e libera a agenda.

## Execução obrigatória no APK

Um serviço só poderá ser concluído e faturado após o técnico:

1. Ler o QR Code do equipamento.
2. Registrar foto inicial.
3. Executar o serviço.
4. Registrar foto final com o equipamento funcionando.
5. Preencher o checklist.
6. Coletar a assinatura do responsável.

Sem qualquer evidência obrigatória, o serviço permanece pendente ou em andamento e não gera cobrança.

## Periodicidade inicial

- Criticidade ALTA: limpeza mensal.
- Criticidade MEDIA: limpeza semestral.
- Criticidade BAIXA: limpeza anual.
- Equipamentos sem criticidade: classificação administrativa antes da programação.

## Fora deste ciclo

Este documento registra a especificação para a próxima fase. Não serão criados agora o motor de agenda, o APK do técnico, o faturamento ou a integração de IA.

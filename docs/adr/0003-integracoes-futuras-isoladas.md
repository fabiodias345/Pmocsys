# ADR 0003: Integrações futuras isoladas

- Status: aceito
- Data: 2026-09-01

## Decisão

IA, dados climáticos e Meta/WhatsApp ficam reservados como módulos e contratos futuros.
Nenhuma credencial, chamada externa ou automação dessas áreas entra na Fase 0.

A leitura de imagens de solicitações é a capacidade de IA já implementada, sujeita à
configuração do provedor e à homologação. Novas aplicações de IA serão avaliadas após a
coleta de dados reais de campo suficientes. Entre as possibilidades estão apoio à triagem
de solicitações, identificação de reincidências no histórico dos equipamentos e resumo de
pendências de auditoria. Essas funções devem produzir sugestões para revisão humana; não
aprovam evidências, não liberam faturamento e não decidem substituições de equipamentos.

## Motivo

Evitar dependências prematuras e manter a fundação determinística, testável e segura.

## Consequências

Quando priorizadas, as integrações deverão ter configuração por ambiente, limites, logs
redigidos, testes de contrato e estratégia de indisponibilidade. As aplicações de IA
deverão usar dados operacionais validados, registrar sugestões e decisões humanas e manter
as regras determinísticas como referência para decisões operacionais.

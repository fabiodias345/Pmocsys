# ADR 0005: Segregação de acesso por estabelecimento

- Status: aceito
- Data: 2026-09-02

## Contexto

O sistema atende o Hospital Universitário (HU) e o Ambulatório de Especialidades do
Hospital Universitário (AEHU). Dados e ações precisam respeitar o estabelecimento ao qual
pertencem.

## Decisão

Equipamentos, unidades, equipes e usuários administrativos são associados a um
estabelecimento quando aplicável. A API é responsável por aplicar o escopo de acesso; os
filtros da interface não são controle de autorização.

O administrador geral pode operar os dois estabelecimentos. Os perfis administrativos
do AEHU operam apenas o AEHU. O Administrador HU (`admin`) opera HU e AEHU. O identificador interno `admin_financial` representa o Administrador AEHU.

## Consequências

Consultas e mutações da API devem validar empresa e estabelecimento. Setores com o mesmo
nome em estabelecimentos distintos permanecem separados pelo vínculo de estabelecimento.

## Estado atual

A segregação continua vigente. Os perfis e seus limites funcionais atuais estão descritos
no [PRD](../../prd.md); este ADR registra o limite arquitetural de autorização, não o
catálogo completo de permissões de cada tela.

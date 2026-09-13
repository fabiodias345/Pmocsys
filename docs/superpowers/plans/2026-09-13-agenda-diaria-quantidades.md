# Agenda Diária com Quantidades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Alterar a geração da agenda para operar somente na data escolhida, com quantidades por serviço e equipes desativáveis no dia.

**Architecture:** A API receberá `quantities` no POST `/agenda/generate` e usará candidatos elegíveis somente para a data, distribuindo-os entre equipes capazes e ativas. A interface abrirá a geração diária com quantidades e removerá a ação de limpar a agenda inteira; as operações diárias existentes continuarão controlando os modos das equipes.

**Tech Stack:** Node.js, PostgreSQL, HTML/CSS/JavaScript, testes `node:test`.

**Spec:** `docs/regras-agenda-operacional.md`, seção 12.

## Global Constraints

- Não reservar tarefas de outras datas durante a geração diária.
- Não duplicar máquina e tipo de serviço.
- Não atribuir serviços a equipe em modo `disabled`.
- Preservar serviços concluídos e o histórico.
- Manter `Limpar este dia`; remover `Limpar agenda inteira` da interface.

### Task 1: Motor diário da API

**Files:** `apps/api/src/scheduler.js`, `apps/api/src/agenda.js`, `apps/api/test/agenda.test.js`

- [ ] Aceitar `quantities` com `filter_cleaning`, `hygienization` e `condenser_cleaning`.
- [ ] Gerar apenas a quantidade solicitada para a data informada.
- [ ] Reaproveitar elegibilidade, criticidade, capacidade, operações diárias e anti-duplicidade.
- [ ] Adicionar teste de geração diária e equipe desativada.

### Task 2: Interface da agenda

**Files:** `apps/web/agenda.html`, `apps/web/agenda.js`, `apps/web/agenda.css`

- [ ] Abrir formulário de geração com quantidades por serviço.
- [ ] Enviar `date`, `quantities` e modos diários para a API.
- [ ] Exibir resultado e saldo não gerado.
- [ ] Remover o botão e o listener de limpar a agenda inteira.

### Task 3: Verificação

- [ ] Executar `node --check` nos arquivos JavaScript alterados.
- [ ] Executar os testes de agenda e scheduler.
- [ ] Validar `git diff --check` e o smoke test da API.

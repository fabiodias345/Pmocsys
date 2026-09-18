# Relatório de preventiva organizado - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Organizar a ficha web/impressa da preventiva anual com FUEL por etapa, fotos identificadas, EPIs e assinatura única do ciclo.

**Architecture:** A API preserva cada etapa em `row.preventive.*`; a consolidação mescla apenas evidências gerais necessárias ao resumo. A UI renderiza cada etapa separadamente e deixa GPS, EPIs, pendência e assinatura no bloco geral.

**Tech Stack:** Node.js, PostgreSQL JSONB, HTML/CSS/JavaScript, impressão do navegador/PDF.

**Spec:** `docs/superpowers/specs/2026-09-17-preventiva-anual-design.md`

## Global Constraints

- Não alterar o fluxo do APK nesta tarefa.
- Evaporadora e condensadora pertencem à mesma máquina e ao mesmo ciclo preventivo.
- A assinatura aparece uma única vez no fechamento do ciclo.
- Fotos devem ser identificadas por etapa e momento: antes/depois.

### Task 1: Dados consolidados de segurança

**Files:**
- Modify: `apps/api/src/reports.js`
- Test: `apps/api/test/preventive-cycle.test.js`

- [x] Escrever teste para preservar e unir EPIs das duas etapas ao consolidar um ciclo.
- [x] Executar o teste e confirmar a falha.
- [x] Mesclar `details.ppe.confirmed` sem duplicações e preservar `workAtHeight`/`confirmedAt`.
- [x] Executar os testes de relatório/preventiva.

### Task 2: Ficha web por etapa

**Files:**
- Modify: `apps/web/relatorios.js`
- Modify: `apps/web/relatorios.css`

- [x] Renderizar cabeçalho da evaporadora e condensadora com FUEL e QR Code.
- [x] Renderizar checklist e medições dentro da etapa correspondente.
- [x] Renderizar fotos em cartões próprios, sem coluna branca lateral, com legenda antes/depois.
- [x] Renderizar EPIs, pendência e assinatura no resumo geral.
- [x] Validar JavaScript e impressão em navegador local.

### Task 3: Verificação e entrega

- [x] Rodar testes Node afetados e `node --check`.
- [x] Rebuild do container web/API se necessário.
- [x] Validar o carregamento da página no navegador e o serviço web atualizado.
- [ ] Commitar e enviar ao GitHub.

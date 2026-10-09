# Finance checklist pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Keep Financeiro focused on monthly closing while letting admins open one place to manage all checklist prices and see the contracted trade name.

**Architecture:** Keep the ten-service catalog and existing price API. Fetch the company profile from `/company-profile`; show `trade_name` as read-only context, then load and edit prices in a responsive side panel opened by “Gerenciar valores”. Preserve existing price IDs and monthly closing behavior.

**Tech Stack:** Node.js API, vanilla JavaScript, HTML, CSS.

---

## Files

- Modify `apps/web/pagamentos.html`: replace the always-visible price table with a management button and accessible side panel.
- Modify `apps/web/pagamentos.js`: load trade name, render all ten prices in the panel, and keep row-level saves.
- Create or modify `apps/web/pagamentos.css`: style the closed panel, overlay, responsive layout, and focus states.
- Do not change `apps/api/src/payments.js` or company profile APIs unless inspection reveals the existing endpoints cannot supply required data.

## Task 1: Move price management into an on-demand panel

- [x] Add a “Gerenciar valores” button to the Financeiro page; keep monthly closing visible when the panel is closed.
- [x] Make the panel accessible by keyboard and screen reader, close it with a labeled button and Escape, and use full-width layout on small screens.
- [x] Render all ten checklist types inside the panel, including services with no saved price. Show unset/demo prices as blank with “Definir valor”.
- [x] Remove the per-checklist company editor. Display the contracted company name from `company-profile.company.trade_name` once in the panel header; if missing, show a link to Documentos.
- [x] Preserve existing saved-price API calls and individual save/error states. Preserve monthly closing calculations and historical values.

## Task 2: Match the approved visual design

- [x] Keep the price list closed by default, with a clear summary and single entry point on Financeiro.
- [x] Style the side panel, overlay, service rows, currency controls, status, and save feedback using existing PMOCSYS tokens.
- [x] Ensure scrolling stays within the panel and the closing page remains usable at desktop and mobile widths.

## Completion

- Do not run automated tests or add test files; repository instructions prohibit them unless requested.
- Review the targeted diff and inspect the page in the browser at desktop and mobile widths.
- Commit the feature changes, push the requested branches, and rebuild the VPS web/API containers as previously requested.

## Spec coverage

- On-demand price management and prominent monthly closing: Tasks 1–2.
- All ten checklists, real saved prices, explicit unset/error states: Task 1.
- Trade name from Documents, with no duplicate per-row company field: Task 1.
- Responsive, keyboard-accessible panel: Tasks 1–2.

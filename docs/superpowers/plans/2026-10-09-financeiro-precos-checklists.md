# Finance checklist pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show all ten billable checklist/service types on Financeiro and let a financial admin enter and save each unit price.

**Architecture:** Keep the service catalog in the existing API-supported types and merge it with the company’s saved prices in the browser, so missing database rows never hide services. Add a company-scoped upsert endpoint and an inline editable table; retain the monthly closing panel below it.

**Tech Stack:** Node.js API, PostgreSQL `service_prices`, vanilla JavaScript, HTML, CSS.

---

## Files

- Modify `apps/api/src/payments.js`: validate and upsert one company/service price while retaining existing ID-based updates.
- Modify `apps/web/pagamentos.js`: render the ten-item catalog, distinguish placeholder prices from real values, and save rows individually.
- Modify `apps/web/pagamentos.html`: load page-specific styles and provide meaningful loading/error/empty states.
- Create `apps/web/pagamentos.css`: responsive finance layout and editable price-row styles without changing shared styles.

## Task 1: Save prices for missing service rows

**Files:** `apps/api/src/payments.js`

- [ ] Add a `PUT /service-prices` branch before the existing numeric-ID route. Validate `item.serviceType` against `TYPES` and `unitPrice` as a finite nonnegative number; return 400 with `valid_price_required` for invalid input.
- [ ] Upsert by `(company_id, service_type)` using `ON CONFLICT`, saving `unit_price`, nullable trimmed `provider_name`, `active`, and `updated_at`; return `{ price }` with status 200.
- [ ] Preserve `financialAdmin` authorization and leave `PUT /service-prices/:id` available for existing callers.

## Task 2: Render and edit the full service catalog

**Files:** `apps/web/pagamentos.js`

- [ ] Define the ten API service types with the existing Portuguese labels: `filter_cleaning`, `hygienization`, `condenser_cleaning`, `corrective`, `duct`, `exhaust`, `pressure`, `air_quality`, `air_curtain`, and `movement`.
- [ ] Merge fetched prices into that catalog by `service_type`; render one row for every catalog item even when the GET response is empty or omits a row.
- [ ] Treat rows whose `provider_name` begins with `VALOR FICTÍCIO` as unpriced in this editor; show a blank currency input and “Definir valor”. Keep legitimate saved amounts visible.
- [ ] Put unit price, responsible company, status, and one “Salvar” action in each row. Do not submit a blank amount. On save, call `PUT /service-prices` with `serviceType`, `unitPrice`, `providerName`, and `active`; update that row on success and show its error inline on failure.
- [ ] Keep the existing monthly-closing behavior and API calls unchanged.

## Task 3: Give Financeiro a clear responsive layout

**Files:** `apps/web/pagamentos.html`, `apps/web/pagamentos.css`, `apps/web/pagamentos.js`

- [ ] Load `pagamentos.css` after the shared and shell stylesheets. Clarify the heading as the service price table, and keep the monthly closing section after the price panel.
- [ ] Style the price panel as the primary surface with readable labels, visible currency inputs, focus indicators, row save states, and horizontal overflow on narrow screens.
- [ ] Make loading, API error, and zero saved-price states explicit while keeping the ten service rows available for entry.

## Completion constraints

- Do not run automated tests or add test files; repository instructions prohibit them unless requested.
- Review the changed diff and inspect the Financeiro page once at desktop and narrow viewport sizes; make only fixes directly tied to the approved design.
- Do not change monthly closing calculations, historical order prices, unrelated pages, or service checklist definitions.

## Spec coverage

- Ten services always visible: Task 2.
- Blank value for unset/demo prices and per-row saving: Tasks 1–2.
- Persisted values and visible save failures: Tasks 1–2.
- Monthly closing remains below the table; responsive layout and explicit states: Task 3.

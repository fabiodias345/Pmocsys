# QAI Multiple Samples Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Allow one QAI room execution to contain any number of microbiological samples, each with its own measurements, photo, laboratory link, and status.

**Architecture:** Keep room-level identification and room photo on the execution. Replace the fixed single-sample UI with a local collection of sample drafts identified by stable client UUIDs. Persist each sample as a child record and make laboratory links unique per execution plus sample, while accepting the existing single-sample payload during migration.

**Tech Stack:** Flutter/Dart, Node.js API, PostgreSQL migrations, existing `/app/sync` ledger and offline queue.

**Spec:** Approved conversation solution for QAI multiple samples.

## Global Constraints

- Preserve the existing QAI room fields and the already-added mandatory room photo.
- Do not use global `ChecklistField.id` as a sample identity or visual position.
- Preserve old completed records and accept the current single-sample format while the app migrates.
- Keep changed production files within the repository's existing architecture; do not refactor unrelated checklist services.

## Review Focus

- A room with 1, 2, and many samples must validate and sync independently.
- Removing an unsaved sample must not remove another sample's answers or photo.
- Retrying offline sync must not duplicate samples, photos, or laboratory links.
- A sample may have a different laboratory status and link from every other sample in the same O.S.
- Existing single-sample records must remain readable in reports and history.

---

### Task 1: Database and laboratory-link contract

**Files:**
- Create: `database/migrations/055_air_quality_samples.sql`
- Modify: `apps/api/src/app-routes.js`
- Test: `apps/api/test/air-quality-multiple-samples.test.js`

**Interfaces:**
- Produces `air_quality_samples` with a stable `client_key`, room execution reference, sample ID, point, measurements, photo metadata, and status.
- Changes `POST /app/air-quality/lab-link` to require `sampleKey` and make the lookup/insertion unique by `(source_type, source_id, sample_key)`.
- Accepts `samples[]` in `/app/sync` details while retaining `checklistAnswers` for legacy records.

- [ ] Write failing source-contract tests asserting the child table, per-sample uniqueness, `sampleKey`, and `samples` payload handling.
- [ ] Run `node --test apps/api/test/air-quality-multiple-samples.test.js`; confirm failure is caused by the missing table/contract.
- [ ] Add the migration with foreign-key-safe sample records, a unique `(source_type, source_id, client_key)`, and indexes for source/status.
- [ ] Update lab-link validation and persistence so an existing link is returned only for the same sample key.
- [ ] Store normalized sample data in the sync ledger details without rejecting legacy single-sample records.
- [ ] Run the focused API test and the existing API tests that cover app sync and QAI lab links.

### Task 2: Flutter sample model and dynamic QAI UI

**Files:**
- Modify: `apps/pmoc_app/lib/features/checklist/checklist_page.dart`
- Modify: `apps/pmoc_app/lib/services/api_client.dart`
- Test: `apps/pmoc_app/test/air_quality_samples_test.dart`

**Interfaces:**
- Adds an internal `AirQualitySampleDraft` with `clientKey`, independent answers, photo, and lab URL/status.
- Adds one initial sample card, `Adicionar amostra`, and removal for added cards.
- Keeps room fields and room photo outside the sample list.

- [ ] Write failing Dart tests for independent sample state, adding/removing cards, and serialization of two samples with distinct client keys.
- [ ] Run `flutter test test/air_quality_samples_test.dart`; confirm failure before implementation.
- [ ] Implement the draft model and card rendering with per-sample controllers/maps, never keyed only by global field ID.
- [ ] Move the current fields 9–10 and sample measurements into each card; keep room identification at the top.
- [ ] Require at least one complete sample and validate each sample separately before enabling finalization.
- [ ] Run the focused Flutter test and `flutter analyze --no-pub`.

### Task 3: Offline sync, per-sample lab links, and compatibility

**Files:**
- Modify: `apps/pmoc_app/lib/features/checklist/checklist_page.dart`
- Modify: `apps/pmoc_app/lib/services/api_client.dart`
- Modify: `apps/api/src/app-routes.js`
- Modify: `apps/api/src/reports.js` only if report normalization needs the child sample list
- Test: `apps/api/test/air-quality-multiple-samples.test.js`, `apps/pmoc_app/test/air_quality_samples_test.dart`

**Interfaces:**
- Sync payload includes `samples: [{ clientKey, sampleId, collectionPoint, answers, photo }]`.
- Lab-link request includes `sampleKey` and returns that sample's URL/status.
- Legacy records with one `ID da amostra microbiológica` remain readable and are normalized as one sample when exposed to the UI/report.

- [ ] Add failing tests for retry idempotency, two lab links under one O.S., and legacy one-sample normalization.
- [ ] Implement sample serialization and photo kinds containing the sample client key, preserving the existing room photo kind.
- [ ] Implement per-sample link generation and display/copy actions.
- [ ] Normalize legacy records at the API/report boundary instead of rewriting historical ledger rows.
- [ ] Run focused API and Flutter tests, then the smallest relevant API test command and `flutter analyze --no-pub`.

## Self-review

- The plan covers schema, UI state, lab-link uniqueness, offline serialization, validation, reports, and backward compatibility.
- No task depends on a global field ID being a visual position.
- The main unresolved runtime validation is a real device test for multiple photos and offline retry; it must be reported separately from automated tests.

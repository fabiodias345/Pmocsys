# PMOCSYS Web Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Improve the PMOCSYS web frontend without changing its product identity or backend contracts.

**Architecture:** Keep the existing static HTML/CSS/JavaScript architecture. Centralize shared visual and interaction rules in `shared.css`, add a small shared navigation behavior in `access.js`, and use existing page-local hooks for feedback messages. Avoid introducing a framework or unrelated dependency.

**Tech Stack:** Static HTML, CSS, browser JavaScript, Node.js checks and existing project tests.

**Spec:** The approved audit in the preceding conversation: unify CSS, make navigation responsive, repair dead navigation links, improve focus/accessibility, replace disruptive feedback where practical, stabilize image layout, and document the visual system.

## Global Constraints

- Preserve the PMOCSYS teal/lime visual identity.
- Preserve existing API routes and page behavior.
- Keep changes minimal and compatible with current static pages.
- Do not claim completion without fresh verification.

---

### Task 1: Document the visual system

**Files:**
- Create: `DESIGN.md`

- [x] Record palette, typography, spacing, navigation, components, responsive breakpoints, focus states, and empty/error/loading rules based on the current UI.
- [x] Add explicit do/don’t rules to prevent future CSS drift.

### Task 2: Make shared navigation responsive and real

**Files:**
- Modify: `apps/web/shared.css`
- Modify: `apps/web/dashboard.css`
- Modify: all internal HTML pages with the shared top navigation
- Modify: `apps/web/access.js`

- [x] Add a keyboard-accessible menu toggle below the mobile breakpoint.
- [x] Keep desktop navigation unchanged in structure, but remove the tiny-font and horizontal-scroll fallback.
- [x] Point Relatórios to `relatorios.html` and PMOC to the existing documentation page or a valid in-page target.
- [x] Ensure the current page is identified with `aria-current="page"` where applicable.
- [x] Add focus-visible states to links, buttons, inputs, and menu controls.

### Task 3: Reduce CSS cascade conflicts

**Files:**
- Modify: `apps/web/shared.css`
- Modify: `apps/web/dashboard.css`

- [x] Consolidate the new shared interaction rules while preserving the current rendered direction.
- [x] Replace `outline: none` focus handling with an explicit visible focus ring.
- [x] Add reduced-motion handling for transitions and animated dashboard elements.
- [x] Keep all new shared tokens and interaction rules in the shared stylesheet.

### Task 4: Improve form and async feedback semantics

**Files:**
- Modify: `apps/web/access.js`
- Modify: `apps/web/agenda.html`
- Modify: `apps/web/agenda.js`
- Modify: `apps/web/usuarios.html`
- Modify: `apps/web/usuarios.js`
- Modify: `apps/web/equipes.js`
- Modify: relevant shared CSS

- [x] Add an `aria-live="polite"` status region to the agenda's main async flow.
- [x] Present the main agenda generation/special-window results inline while preserving destructive confirmations.
- [x] Ensure generated remove controls have accessible labels.
- [x] Preserve existing field names and labels in the affected flows.

### Task 5: Stabilize images and content states

**Files:**
- Modify: `apps/web/dashboard.html`
- Modify: `apps/web/equipes.js`
- Modify: relevant CSS

- [x] Add explicit image dimensions and lazy loading for below-fold team photos.
- [x] Add explicit dimensions and high fetch priority to the above-fold dashboard image.
- [x] Preserve existing alt text and decorative SVG hiding.

### Task 6: Verification

**Files:**
- No source changes.

- [x] Run syntax checks for changed JavaScript.
- [x] Run the focused web quality tests.
- [x] Re-scan for invalid focus overrides, missing image dimensions, and navigation rewriting.
- [x] Review the final diff and report the full-suite sandbox limitation.

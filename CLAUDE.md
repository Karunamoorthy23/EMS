# Employee App — Claude Code Project Instructions

## Project Overview

-   **Frontend**: React + Vite (`frontend_v2/`)
-   **Backend**: Flask Python (`backend_v2/`)
-   **Branch convention**: feature branches off `main`

---

## Available Custom Skills (Slash Commands)

### `/refactor-agents`

**Purpose**: Launch a 3-agent refactor team (Frontend, Backend, QA) for safe, phased refactoring.**Use when**: Removing duplication, improving maintainability/performance — NO new features.**Agents**:

-   Agent 1 — Frontend Agent (React + Vite, 15+ yrs): Internal refactor only, no UI/UX changes
-   Agent 2 — Backend Agent (Flask Python, 15+ yrs): Internal refactor only, no API contract changes
-   Agent 3 — QA / Test Agent (15+ yrs): Baseline capture, test creation, regression validation, final sign-off

**Execution Phases**:

Phase

Description

Owner

0

Baseline Capture (bundle size, render paths, API latency)

All

1

System Understanding (duplicates, smells, dead code)

All

2

Test Case Creation (**NO refactoring yet**)

QA

3

Parallel Refactoring (FE + BE independently)

FE + BE

4

Validation (all tests green, no metric regression)

QA

5

Final Review & Report (before/after, rollback risks)

All

**Hard Rules**:

-   No UI/UX changes
-   No API contract changes
-   No feature additions
-   No partial refactors or TODOs
-   QA can block refactor if coverage is insufficient

**Testing Stack**:

-   Frontend: React Testing Library + Vitest/Jest
-   Backend: Pytest + Flask test client

**Invocation**: `/refactor-agents`

---

## Global Coding Rules

-   No TypeScript in frontend (JavaScript only)
-   React: functional components + hooks only
-   `useEffect` must be declared after all other hooks
-   Flask: use blueprints/services/repositories pattern
-   No assumptions — open questions must be resolved before implementation
-   No scope creep — new features require a new epic/approval flow

## Security & Quality

-   No breaking API changes without explicit approval
-   All shared utilities must be documented in `docs/utils`
-   Maintain current auth and permission logic
-   No increase in JS bundle size without justification
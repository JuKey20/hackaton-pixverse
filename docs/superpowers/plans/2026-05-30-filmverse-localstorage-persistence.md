# FilmVerse LocalStorage Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist FilmVerse demo state (generated clips, progress, active playback position, mock votes) to `localStorage`, with a Reset button to clear and rebuild the story.

**Architecture:** Add a small state serializer/deserializer in `index.html` that (1) loads saved overrides on startup and (2) saves whenever the relevant state changes. Provide a scoped reset action that only removes FilmVerse keys.

**Tech Stack:** Single-file HTML + Tailwind + vanilla JS, `localStorage`

---

## File Structure

- Modify: `d:\laragon\www\pixverse-hackathon-project\index.html`
  - Add persistence helpers (`loadDemoState`, `saveDemoState`, `applyDemoState`, `resetDemoState`)
  - Add UI button for reset (near PixVerse Generator section)
  - Wire persistence into generator attach flow, routing, votes, and playback state

---

### Task 1: Define persisted schema + helpers

**Files:**
- Modify: `d:\laragon\www\pixverse-hackathon-project\index.html`

- [ ] **Step 1: Add constants and schema**

Add:

```js
const FILMVERSE_STORAGE_KEY = "filmverse_demo_state_v1";
```

Persisted shape:

```js
{
  v: 1,
  savedAt: 0,
  storyGraph: { root: { segments: [...] }, branch_a: { segments: [...] }, branch_b: { segments: [...] } },
  player: { activeNodeId: "root", activeSegmentIndex: 0 },
  progress: { visited: ["root"], path: ["root"] },
  votes: { A: 0, B: 0 }
}
```

- [ ] **Step 2: Implement load/save helpers**

Add functions:

```js
function loadDemoState() { ... }
function saveDemoState() { ... }
function applyDemoState(state) { ... }
function resetDemoState() { ... }
```

Rules:
- Never throw from load; return `null` on parse failure.
- Only persist FilmVerse data; do not touch other keys.
- Validate basic types (arrays/strings/numbers) before applying.

- [ ] **Step 3: Apply on startup before first transition**

In `init()`:
- `applyDemoState(loadDemoState())` before `render()`/`transition(...)`.

---

### Task 2: Persist mutations (generator, routing, votes)

**Files:**
- Modify: `d:\laragon\www\pixverse-hackathon-project\index.html`

- [ ] **Step 1: Persist storyGraph segment changes**

After successful `attachSegment(...)` in generator flow:
- call `saveDemoState()`

- [ ] **Step 2: Persist progress/path**

When `app.visited` / `app.path` are updated in `MAIN_PLAYING`:
- call `saveDemoState()`

- [ ] **Step 3: Persist player position**

When `app.activeNodeId` / `app.activeSegmentIndex` are set:
- call `saveDemoState()`

- [ ] **Step 4: Persist mock votes**

In mock voting path:
- save votes to FilmVerse state in addition to existing `filmverse_votes_episode2`
- on init, if FilmVerse state exists, prefer it as the source of truth for the chart

---

### Task 3: Reset button (clear local state)

**Files:**
- Modify: `d:\laragon\www\pixverse-hackathon-project\index.html`

- [ ] **Step 1: Add Reset button to Generator panel**

Add button:
- `id="genResetBtn"`
- Label: `Reset Demo`

- [ ] **Step 2: Wire click handler**

On click:
- confirm (optional minimal `confirm(...)`)
- `resetDemoState()`
- reset in-memory `app` fields (`visited`, `path`, `activeNodeId`, `activeSegmentIndex`, `unlockRemix`, etc.)
- reset mock votes chart to defaults
- re-render + transition to `INIT_LOAD` (or directly `MAIN_PLAYING` root)

---

### Task 4: Manual verification checklist

- [ ] **Step 1: Generate root Segment 1 (Replace)**
Expected:
- video plays
- `localStorage` contains `filmverse_demo_state_v1`

- [ ] **Step 2: Refresh page**
Expected:
- root plays the generated clip without re-attaching

- [ ] **Step 3: Append a second segment**
Expected:
- segment 1 plays then auto-advances to segment 2

- [ ] **Step 4: Cast mock votes**
Expected:
- refresh preserves tally

- [ ] **Step 5: Reset Demo**
Expected:
- restored to defaults
- generated segments removed from active story (files remain on disk)


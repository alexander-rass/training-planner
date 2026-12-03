# Roadmap and Copilot Handoff

Last reviewed: 2026-12-03

This is a suggested roadmap, not a commitment to implement every item. The app already covers the core pilot workflow. Pick one follow-up at a time and confirm the desired behavior before making larger product decisions.

## Current state

The project is a static Angular app for one trainer to assemble a soccer training plan and share it as formatted WhatsApp text. There is no application server or backend.

Implemented:

- Load a local training-data JSON file or select a preloaded dataset from [`data/datasets.json`](./data/datasets.json).
- Validate the JSON and its references when loading.
- Filter drills by data-defined labels, select drills for stages, and choose per-drill modifications.
- Add/delete drills and edit their titles, available stages, and label assignments in an in-memory working copy.
- Add, edit, reorder, and delete coaching points for each drill.
- Manage labels: create, rename, and delete labels; assign them to drills; choose main-filter labels; and handle deletion of used labels with warnings, reassignment, or cancellation.
- Manage reusable modifications: create and rename modifications and options, assign modifications to drills, and delete or reassign used modifications with option mapping. Valid selected-plan options are preserved where possible.
- Manage stages: add and rename stages, change their order and default drill counts, and delete them with a usage warning and reassignment or unassignment.
- Organize edit mode around a hub with dedicated Drills, Stages, Labels, and Modifications areas. Label and modification managers use searchable lists and focused detail screens; creating a label clears the search and opens the new label for editing. Drill details show assigned labels and modifications with searchable add pickers and per-item removal. Drill search, detail, and return navigation remain separate.
- Edit descriptions in a visual Markdown editor with bold, italic, bulleted-list, and numbered-list formatting. The editor displays formatted text and stores Markdown.
- Search by title, description, coaching point, or label, and filter by stage or label. Open drills in a separate detail screen, with a back action that retains search filters.
- Validate edits immediately and retain the prior valid data when a change is rejected. Reload the selected preloaded dataset explicitly, including after edits.
- Preview/copy the plan as WhatsApp-formatted text and export the current training data as JSON.
- Create a blank `schemaVersion: 1` dataset from the welcome screen without loading a file. Drills may be created unassigned and assigned to stages later; export downloads the working copy as a new JSON file.
- German and English interface strings. The browser's preferred language is checked on each startup; German is the fallback. The choice is not saved.
- Build and deploy scripts include the project's MIT license and generated third-party notices.
- Playwright smoke tests cover the planner preview, modification reassignment, JSON export (including optional diagram preservation), and editor layout in desktop Chromium and iPhone 13-sized WebKit emulation. There is no CI workflow; device emulation does not replace real-device checks.
- Refactored the app into a small shell with separate data-source, data-editor, plan-view, and validated data-store responsibilities. Focused editor and planner tests live with their components; app-level tests cover integration flows.
- Extracted the Stages and Labels managers into screen components. Both emit typed data-change requests and validation errors while the editor shell retains the single validated update path; focused tests live with each screen, with app-level plan integration coverage retained.
- Extracted the Modifications manager into its own screen component. It emits typed data-change requests, including plan-selection mappings, while the editor shell retains the single validated update path; focused tests live with the screen, with planner mapping integration coverage retained at the app level.
- Extracted the Drills screen, including search, detail editing, coaching points, and searchable label/modification assignment. Drill changes use the shell's validated update path; focused tests live with the screen, while the shell retains filter values across navigation and retargets filters when stages or labels are deleted.
- Extracted modification-selection reconciliation into a pure helper with focused tests. The plan view continues to preserve valid choices, apply modification/option mappings, and clear selections that are no longer valid.

Important current constraints:

- Training-data editing covers the catalog and drill content needed by the current schema. New data is validated on every change and before export.
- Edits and the selected plan exist only in memory. Refreshing loses both. Export downloads the working copy; it does not overwrite the source file or store data in the browser.
- Replacing a dataset warns before discarding edits that have not been exported. Deleting a drill clears any selected plan slots for it.
- A drill may be unassigned from all stages. Blank datasets can be created without loading JSON; editing remains transient and must be exported before refreshing.
- Stage order/default drill counts can be edited in the stage manager. The app does not yet provide a diagram editor.
- Training content remains in the language authored in its JSON file. Only the app interface is localized.
- Markdown is rendered for descriptions/coaching points, but raw HTML and Markdown images are not rendered. Do not bypass Angular's normal HTML sanitization or load arbitrary external images.
- The current MIT intent includes the app, handcrafted training data, and the edited AI-generated icon. Third-party dependencies and third-party names/logos/material may have separate rights.

See [`README.md`](./README.md) for the current data format, local commands, and deployment instructions.

## Suggested roadmap

### 1. Refactor the training-data editor

Before adding more editing features, reduce the size and coupling of the editor. The main pressure points are the combined navigation, drill editing, stage and label managers, and modification/option management in [`training-data-editor.ts`](./src/app/training-data-editor.ts) and its large template. The feature tests and app integration tests have also grown into large files.

Refactor one vertical slice at a time, moving a screen's template, local state, handlers, and focused tests together:

1. Define the shell/screen boundary. The shell keeps dataset-wide state, navigation, error display, and the single validated update path through `TrainingDataStore`. Screens own local UI state and emit typed change requests; preserve the app-level event that passes modification-selection mappings to the planner. The boundary is established, and the Stages screen is its first extracted implementation.
2. Extract Stages as the first vertical slice. Keep stage edits, deletion/reassignment behavior, and focused tests together; retain app tests for cross-feature effects such as plan updates. This increment is implemented.
3. Extract Labels, Modifications, and Drills as separate increments. All three screens are extracted with focused tests; `app.spec.ts` retains planner integration coverage. This increment is implemented.
4. Move modification-selection mapping and reconciliation into a pure helper with independent tests. Implemented in `training-plan.ts`; preserve valid selections where possible and clear invalid ones.
5. Revisit shared presentation and styles after the screen boundaries stabilize. The affected-drill summaries in deletion flows may justify a small presentational component, but keep entity-specific reassignment behavior in its screen rather than creating a generic manager. Editor styles currently live mostly in the global stylesheet; account for Angular style scoping when moving them.

Use the Playwright smoke tests as a user-visible safety net while preserving the existing unit and integration coverage. Avoid a big-bang rewrite.

### 2. Validate the real trainer workflow

Use the app to create and share a few actual sessions. Record friction points and decide which optional features below would solve a real problem. Keep the current lightweight workflow if it is sufficient.

### 3. Design and add drill diagrams

The user has identified diagrams as a future feature, with fixed entries such as players and goals placed freely. Agree on the diagram format before implementing it.

Suggested sequence:

1. Define a small declarative schema for elements (for example players, balls, goals, cones, arrows, and zones), positions, and accessible text.
2. Add a read-only renderer for a few representative diagrams and test it on mobile.
3. Consider an authoring/editor UI only after the schema and rendering approach are validated.

Prefer normalized coordinates and known element types over arbitrary executable markup or unrestricted image URLs. Do not assume which elements or editing gestures are required; confirm them with the trainer.

### 4. Consider session-plan refinements only when needed

Possible additions include durations, a plan title/date, changing stage order, duplicating drills, or saving/restoring a draft. These are not part of the current pilot. Decide each independently; in particular, ask before adding browser persistence or changing the fixed-stage workflow.

### 5. Improve data and release confidence

- Add a check that every preloaded dataset listed in the catalog exists and passes the same schema/reference validation used at runtime.
- Keep focused tests for loading, replacement confirmation, editor operations, reference cleanup, WhatsApp formatting, localization, and JSON export.
- Check keyboard use, screen-reader labels, and narrow-screen layout as the UI grows.
- Keep license notices in the deployed output. Do not publish/deploy unless explicitly requested.

## Starting a new Copilot session

Share this document and [`README.md`](./README.md), then give the new session a concrete task. Useful project context:

- Stack: Angular 22, TypeScript, npm, Vitest. The app is static; there is no backend.
- Training data is JSON under [`data/`](./data/). The catalog is `data/datasets.json`; new preloaded files must be added to that catalog and included by the existing build asset configuration.
- Keep user-facing UI text in German/English translation resources. Dataset content is not translated.
- The user's preferred language is read from browser preferences at every startup. Do not add cookies or persist language selection.
- Preserve the JSON validation and normal Angular sanitization. Raw HTML and Markdown images are intentionally not rendered.
- The selected plan and editor changes are transient. Do not add browser persistence.
- The user prefers to do manual browser checks; run relevant unit tests/builds and give a concise manual-check list when appropriate.
- Check `git status` before editing and preserve unrelated or untracked user files.

Useful commands:

```sh
npm test -- --watch=false
npm run build
```

`npm run deploy` publishes to GitHub Pages; do not run it without explicit authorization.

Suggested prompt to paste into a new session:

> This is the static Angular soccer training planner described in `README.md` and `ROADMAP.md`. Please read both first, inspect the current worktree, and preserve unrelated changes. Continue the agreed data-editor roadmap one increment at a time. Do not add browser persistence; preserve optional diagram data. Ask before making decisions outside the agreed scope. Run the relevant tests/build and do not deploy.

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
- Attach JPEG or PNG images to a drill, preview them in planning mode, and remove them in the editor. Newly uploaded images are converted to JPEG and downscaled to a configurable per-image size target before being stored as Base64.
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
- Extracted duplicated drill label/modification assignment UI into a shared, focused assignment component. It preserves one-open-picker behavior and focused component coverage.
- Separated editable DOM-to-Markdown serialization into a pure module with direct serializer tests. The Markdown description editor retains contenteditable, formatting, and selection state.
- Split app-level integration coverage into core, data-loading/replacement, and editor-to-plan workflow specs, with shared fixture setup.
- Extracted stage-plan reconciliation and slot resizing into pure plan transformations with focused tests.

Important current constraints:

- Training-data editing covers the catalog and drill content needed by the current schema. New data is validated on every change and before export.
- Edits and the selected plan exist only in memory. Refreshing loses both. Export downloads the working copy; it does not overwrite the source file or store data in the browser.
- Replacing a dataset warns before discarding edits that have not been exported. Deleting a drill clears any selected plan slots for it.
- A drill may be unassigned from all stages. Blank datasets can be created without loading JSON; editing remains transient and must be exported before refreshing.
- Stage order/default drill counts can be edited in the stage manager. The app does not yet provide a diagram editor.
- Drill photos are separate from the optional `diagram` field. The initial limits are five images per drill, 20 MB per original upload, and 50 MB total per drill. New uploads are converted to JPEG and downscaled using the configured per-image size target.
- Training content remains in the language authored in its JSON file. Only the app interface is localized.
- Markdown is rendered for descriptions/coaching points, but raw HTML and Markdown images are not rendered. Do not bypass Angular's normal HTML sanitization or load arbitrary external images.
- The current MIT intent includes the app, handcrafted training data, and the edited AI-generated icon. Third-party dependencies and third-party names/logos/material may have separate rights.

See [`README.md`](./README.md) for the current data format, local commands, and deployment instructions.

## Suggested roadmap

### 0. Alpha 0.2.0 release

The first alpha is released as `0.2.0`, a pre-stability milestone rather than a final `1.0.0` release.

- Package metadata and the in-app footer use version `0.2.0`.
- Deployment remains an explicit manual step. CI is not required for this project or this release.
- No browser persistence or unrelated product workflow changes are included.

The alpha should receive real tester feedback before any additional refactoring or release-hardening work is prioritized.

### 1. Delay until tester feedback

1. **Add repeatable release automation.** There is currently no CI workflow. Add a workflow that runs unit tests and the production build sequentially on a clean checkout, and run the Chromium and iPhone-sized WebKit Playwright smoke suite in CI when the project browser dependencies are available.
2. **Validate every shipped preloaded dataset.** `data/datasets.json` is checked by a catalog parser, and the selected JSON is validated only when loaded in the browser. Add a build/test check that every catalog entry exists under `data/`, can be parsed with [`parseTrainingData`](./src/app/training-data.ts), and passes its schema and reference validation before assets are released.
3. **Complete an accessibility and real-device release pass.** Automated smoke coverage is not sufficient for keyboard use and touch behavior. Check the main planner and editor with keyboard-only navigation, visible focus, screen-reader labels, contenteditable formatting, dialog/cancel flows, narrow layouts, and at least one real iPhone and Android-sized browser before publishing. A first release should have no known trap or inaccessible critical workflow.
4. **Verify generated output and notice packaging.** Keep and explicitly test the production build post-step that copies the MIT license and third-party notices. Confirm the deployed artifact contains the license/notices and that the base-path asset and preloaded-dataset paths work from the built site.
5. **Perform a real-trainer release smoke.** Exercise creating or loading a dataset, editing catalog/drill content, preserving optional diagram data, replacing or reloading data, exporting JSON, copying a plan, and refreshing/transient-loss behavior. Record a concise manual checklist rather than adding browser persistence.

### 2. Possible future steps

1. **Adopt signal-based component inputs and outputs selectively.** The app is already Angular 22 and uses signals heavily, but several components still use `@Input`, `@Output`, `EventEmitter`, and `OnChanges`. This is valid current Angular code, not a required refactor. Migrate high-change boundaries one component at a time only if it improves type safety or clarity; do not undertake a behavior-risky wholesale migration.
2. **Review component boundaries only if maintenance pain appears.** The larger editor/spec files are established cohesive areas: [`training-data.ts`](./src/app/training-data.ts) is a schema-validation gateway, while the Modifications and Drills managers combine entity state with deletion and reassignment workflows. Avoid splitting by line count alone. Extract another boundary only for a repeated rule or a testable dependency.
3. **Make release and data validation tooling more complete.** After first release, consider a script that validates all JSON files (including unlisted files), detects catalog drift, and checks license-notice output as part of CI. Keep runtime validation for user-selected files.
4. **Expand browser checks from emulation to a short matrix.** Preserve the existing desktop Chromium and iPhone 13-sized WebKit smoke tests, then add cases for only recurring bugs or critical workflows. Real-device checks remain preferable to broad, fragile end-to-end duplication.
5. **Improve resilience and observability if deployment evidence warrants it.** Consider granular HTTP, translation, clipboard, and export telemetry or retry UX only if real users report failures. Avoid analytics or persistence that conflicts with the static/privacy model.
6. **Modernize dependencies by normal scheduled upgrades.** Keep Angular and TypeScript, Playwright, Marked, translations, and Vitest on a current compatibility-tested set. Upgrade after a lockfile-backed build and test pass rather than mixing dependency and feature changes.

### 3. Validate the real trainer workflow

Use the app to create and share a few actual sessions. Record friction points and decide which optional features below would solve a real problem. Keep the current lightweight workflow if it is sufficient.

### 4. Add drill photos in small increments

Trainer feedback identified actual drill photos—not editable pitch diagrams—as essential. Keep images attached directly to drills in training JSON. Upload and preview should work locally in the browser; do not add server upload or browser persistence. Preserve optional diagram data unchanged.

Suggested sequence:

1. **Complete — upload, preview, and delete.** The validated drill-level `images` array stores JPEG/PNG MIME type and Base64 data, validates image metadata and limits, and supports upload/removal in the editor plus preview in planning mode. Limits are five images per drill, 20 MB per original upload, and 50 MB total per drill.
2. **Complete — downsize and encode.** New JPEG/PNG uploads are converted in-browser to JPEG and resized until they fit the configured maximum output size. The editable target defaults to 0.4 MB and ranges from 0.1 to 20 MB. It applies only to new uploads; existing images remain unchanged. Preserve image orientation and validate the resulting payload size.
3. **Implemented — share images with the plan.** Share images from selected drills together or one at a time through the native file share sheet, with drill titles and image numbers in the shared text. Repeated use of a drill shares its images once. Individual image downloads remain available as a fallback. Verify the actual text-and-image result with WhatsApp on target iOS and Android devices; browser share-sheet support alone does not guarantee consistent WhatsApp behavior.
4. **Consider further image controls from tester feedback.** Captions/alt text, image ordering, replacing an image, or limits on the number of images are possible follow-ups, not assumptions for the initial upload workflow.

Do not embed images in Markdown or permit arbitrary external image URLs. Keep normal Angular sanitization, validate the image data and metadata on load/export, and keep images independent of the optional `diagram` field.

### 5. Design and add drill diagrams

Editable diagrams remain a separate possible future feature; photo support does not imply that diagrams are required. If trainer feedback identifies a need, agree on the diagram format before implementation.

Suggested sequence:

1. Define a small declarative schema for elements (for example players, balls, goals, cones, arrows, and zones), positions, and accessible text.
2. Add a read-only renderer for a few representative diagrams and test it on mobile.
3. Consider an authoring/editor UI only after the schema and rendering approach are validated.

Prefer normalized coordinates and known element types over arbitrary executable markup or unrestricted image URLs. Do not assume which elements or editing gestures are required; confirm them with the trainer.

### 6. Consider session-plan refinements only when needed

Possible additions include durations, a plan title/date, changing stage order, duplicating drills, or saving/restoring a draft. These are not part of the current pilot. Decide each independently; in particular, ask before adding browser persistence or changing the fixed-stage workflow.

### 7. Improve data and release confidence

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
npm run test:e2e
npm run build
```

`npm run deploy` publishes to GitHub Pages; do not run it without explicit authorization.

Suggested prompt to paste into a new session:

> This is the static Angular soccer training planner described in `README.md` and `ROADMAP.md`. Please read both first, inspect the current worktree, and preserve unrelated changes. Continue the agreed data-editor roadmap one increment at a time. Do not add browser persistence; preserve optional diagram data. Ask before making decisions outside the agreed scope. Run the relevant tests/build and do not deploy. Please run tests and builds sequentially as my laptop is old and tends to crash on overload. Do not start the app on your own. If you need functional checks on the app then either ask me or create new e2e tests.

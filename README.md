# Stock Asset Cleanup

Eagle plugin for cleaning up imported stock asset folders from configurable sources (Vecteezy by default).

The plugin scans the selected Eagle folder and child folders, builds a review report, and only applies the actions shown in that report.

## Cleanup Modes

Choose a **Source**, then **Vector** or **Photo**, before scanning.

### Vector mode

- Moves redundant license PDFs to Eagle trash.
- Moves exact-match JPG/PNG/WebP previews to Eagle trash when a same-folder vector exists.
- Trashes redundant `.ai` files when a matching `.eps` exists in the same bundle (same base filename).
- Adds the configured source tag (default `source:vecteezy`).
- Removes the configured name prefix and source ID from remaining item names (keeps descriptive slug/creator text).
- Writes source metadata into Eagle Notes and Source URL when filename parsing succeeds.
- Recovers notes/URL/rename for previously stripped filenames that still contain a source ID when the item already has the source tag.
- Flags stripped-prefix filenames with a source ID but no source tag in **Needs Review** instead of guessing.
- Optionally moves remaining vector/source files to the configured vector destination folder (default `/Resources/Stock Vectors/`).

### Photo mode

- Moves redundant license PDFs to Eagle trash.
- Does not trash image previews.
- Adds the configured source tag.
- Removes the configured name prefix and source ID from remaining item names.
- Writes source metadata into Eagle Notes and Source URL when filename parsing succeeds.
- Optionally moves remaining photos to the configured photo destination folder (default `/Resources/Stock Photos/`).
- Flags unexpected vector files for review.

Trash actions use Eagle trash, not filesystem deletion.

## Settings

Open **Settings** from the header to manage destination folders and cleanup sources:

### Destination folders

- **Vector destination** — where vector cleanup moves remaining assets (searchable typeahead over Eagle folders)
- **Photo destination** — where photo cleanup moves remaining assets

Move is disabled when you scan a folder that is already the configured destination for the active mode (hover the Move button for the reason).

### Source settings

- Source name and **Match scope** (`Filename rules` or `Folder (everything in scan)`)
- Source tag (`source:*`, pick from existing Eagle tags — casing is preserved)
- Optional name prefix (for filename-scoped sources)
- Filename layout: delimiter, source token position, source ID position/format, creator segment
- URL templates for vector, photo, or default modes (`{sourceId}`, `{creator}`, `{source}`)
- Notes template for Eagle Notes (`{sourceId}`, `{creator}`, `{sourceUrl}`)
- Optional advanced regex fallback + filename tester

Default presets include **Vecteezy** and **Unsplash**.

**Unsplash filename caveat:** Unsplash uses hyphens both between segments and inside creator names (e.g. `safwan-thottoli-FZBoZOmI9hs-unsplash`). The Unsplash preset parses from the right: trailing `unsplash`, mixed-case photo ID, then a lowercase creator prefix. Filenames with uppercase creator tokens or all-lowercase photo IDs are flagged in **Needs Review** instead of being auto-processed.

Settings are saved to `settings.json` beside the plugin manifest.

## Files

- `manifest.json` - Eagle plugin manifest
- `index.html` - plugin UI
- `plugin.js` - Eagle integration and cleanup workflow
- `settings-store.js` - settings load/save and validation
- `settings.js` - in-window settings panel
- `cleanup-core.js` - scan/report rules (testable outside Eagle)
- `settings.json` - default source configuration
- `test/cleanup-core.test.js` - Node-based rule tests

## Install For Local Eagle Testing

Symlink this repo into Eagle's plugin directory (recommended for development):

```bash
ln -sfn "/path/to/eagle-stock-asset-cleanup" "$HOME/Library/Application Support/Eagle/Plugins/stock-asset-cleanup"
```

Remove any older plugin symlink folder if you still have one from a previous install (for example `vecteezy-cleanup`).

Restart Eagle or reload the plugin window after updating the symlink.

## Usage

1. In Eagle, select the parent import folder.
2. Open **Stock Asset Cleanup**.
3. Choose a **Source** and **Vector** or **Photo** mode.
4. Review the action sections after scan.
5. Click **Apply Actions** to tag, rename, update notes/URL metadata, and trash preview/license items.
6. Optionally click **Move to Stock Vectors** or **Move to Stock Photos**.

The scan runs automatically when the plugin window opens or comes back into focus, and can be rerun with **Scan Current Folder**.

## Safety Rules

- Scans the selected folder recursively.
- Vector mode pairs previews with vectors only within their actual folder.
- Moves trash candidates before tag/rename actions.
- Does not hard-delete files.
- Does not trash protected previews tagged `asset:stock-photo` in vector mode.
- Skips starred, annotated, commented, protected, or already-deleted cleanup candidates where relevant.
- Optional destination moves remove scanned source-folder memberships and preserve unrelated folder memberships.
- Move is disabled when the scanned folder equals the configured destination for the active mode.

## Test

```bash
npm test
```

## Local UI Preview

```bash
npm run dev
```

Open `http://127.0.0.1:5173/`.

This preview renders a mock report for layout work. Apply and move actions are disabled outside Eagle, but settings editing works in memory.

<p align="center">
  <img src="brand/logo.svg" width="96" height="96" alt="">
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="brand/mark-white.svg"
    >
    <img
      src="brand/mark.svg"
      height="50"
      alt="Itera"
      style="position: relative; top: -20px; left: 10px;"
    >
  </picture>
</p>

<hr style="background:#f2f2f2;">

<h3 align="center">A desktop Kanban client for GitHub Projects v2.</h3>
<br>


![Main Screenshot](main.png)

<details open>
<summary>More Screenshots</summary>

| Settings Window | Task View | Archive View |
| :---: | :---: | :---: |
| ![Settings Window](settings.png) | ![Task View](task.png) | ![Archive View](archive.png) |
<br>
</details>




Itera is a desktop Kanban client for **GitHub Projects v2**, built with Tauri v2, SolidJS and Park UI.

- One column per option of the project's **Status** field (plus "No Status" when needed).
  Columns share the window's width and scroll sideways once they reach their minimum width.
- Drag cards between and within columns. The board updates right away, then GitHub is updated
  in the background (`updateProjectV2ItemFieldValue`, `updateProjectV2ItemPosition`). If a call
  fails, the card goes back and a toast explains why.
- Swimlanes by any single-select field (Tag, Priority, ...), like GitHub's board "Group by".
  The default is whatever the project's first board view groups by on GitHub; the header picker
  changes it per project. Dropping a card in another lane sets that field too. Lanes collapse.
- Cards show their single-select values (Priority, Tag, ...) as coloured badges, then issue labels.
  Set them from the card's detail panel.
- Search (`Ctrl+K` / `⌘K`), filter by field value (Tag, Priority, ...), label and assignee, refresh (`F5` / `Ctrl+R`).
- Light, dark, or follow the system theme.
- Settings (gear icon) has three tabs:
  - **Account:** the GitHub token.
  - **Appearance:** theme; UI font (presets, or any installed font by name); task details as a
    right drawer, left drawer or centred modal; frameless window (the header becomes the title bar,
    with its own minimize / maximize / close).
  - **Colours:** local-only overrides. Recolour any Status, Tag, Priority or Size option, and tint
    the board, columns, cards and swimlanes. Nothing here is written to GitHub.
- Click a card to see its details: status, labels, assignees, the Markdown description, and an
  *Open on GitHub* button. Draft issues can be edited there, and the `+` on a column creates a
  draft in that column.
- **Convert to issue:** turn a draft into a real issue in a repository you pick (the project's
  linked repositories are listed first). It keeps its place, fields and colour on the board.
- **Archive:** archive a card from its details (a toast offers *Undo*). The **Archived** tab lists
  archived items, newest first, with the same search and filters, and restores them to the board.
- The personal access token is stored in the OS credential store (Windows Credential Manager,
  macOS Keychain, Secret Service on Linux), never in web storage.

## Token

Create a **classic** personal access token with the scopes `project`, `repo` and `read:org`
(Settings → *Create a token on GitHub* opens the form with them preselected). The app checks it
against the GraphQL `viewer` query before saving it.

## Development

Requires Node 22+ and a Rust toolchain ([Tauri prerequisites](https://tauri.app/start/prerequisites/)).

```sh
npm install          # also runs `panda codegen` (prepare script)
npm run tauri dev    # run the app
npm run typecheck
npm run tauri build  # installer in src-tauri/target/release/bundle
npm run icons        # rebuild the app icons from brand/ (dev and build run this first)
```

## Icons

`brand/logo.svg` (the square one) is the app icon; `brand/mark.svg` is the wordmark, with
`brand/mark-white.svg` as its copy for dark backgrounds. Export `logo.svg` from Illustrator with
**Use Artboards** ticked, so its viewBox is the 32 × 32 artboard.

`scripts/build-icons.mjs` renders every file in `src-tauri/icons` and `public/favicon.svg` from
it. Up to 64 px it snaps the bars, tile and highlight to whole pixels so they stay sharp. A PNG in
`brand/` named for its size (`46x46.png`) replaces the render at that size, for frames exported by
hand.

On Windows the app also sets the window's large (taskbar) icon from the 46 px frame
(`TASKBAR_ICON_PX` in `src-tauri/src/lib.rs`): Tauri only sets the 32 px small icon, which a
taskbar with larger icons would otherwise enlarge and blur.

## Layout

| Path | What |
| --- | --- |
| `src-tauri/src/lib.rs` | Tauri setup, the taskbar icon, and the keyring commands `get_token`, `set_token`, `delete_token` |
| `src-tauri/capabilities/default.json` | Permissions: HTTP only to `api.github.com/graphql`, opener only for http(s) URLs |
| `src/lib/github.ts` | Typed GraphQL queries and mutations |
| `src/lib/store.ts` | App state (Solid store), optimistic moves, mutation queue |
| `src/components/` | Header, view tabs, board, archive, columns, cards, drawer and dialogs |
| `brand/`, `scripts/build-icons.mjs` | Logo, wordmark and the icon build (see [Icons](#icons)) |
| `src/components/ui/`, `src/theme/` | Park UI components and theme (generated by the Park UI CLI) |

## Styling

There are no stylesheets: everything comes from Park UI's recipes and Panda CSS tokens, with
style props for layout. `src/index.css` only declares Panda's cascade layers.

Light and dark themes come from Park UI's tokens. The header button cycles **System → Light →
Dark**; System follows the OS setting and updates when it changes. `src/lib/theme.ts` toggles the
`dark` class on `<html>` and keeps the native title bar and window background in step.

## Adding Park UI components

```sh
npx @park-ui/cli add <component>
```

Two bugs in `@park-ui/cli` 1.0.1 need fixing by hand after `add`:

1. On Windows it writes theme imports in `panda.config.ts` as `"~\\theme\\..."`. Change them to
   `"./src/theme/..."`.
2. It registers slot recipes (any file in `src/theme/recipes` that uses `defineSlotRecipe`) under
   `recipes` instead of `slotRecipes` in `src/theme/recipes/index.ts`. Move them.

Park UI's components target Panda CSS **v1**. Panda v2 renamed the `createStyleContext` helper
they use, so keep `@pandacss/*` on `^1`.

# Extending the interface

SDK 2 lets a plugin add real interface rather than only Markdown panels: right-sidebar tabs, status-bar widgets, editor blocks, page-tree item types, canvas cards and Home widgets. Each of these is an **HTML view**, a sandboxed iframe you fill with your own HTML, CSS and script. The assistant uses the same methods, so anything it can build, a plugin can build too.

| Surface | Methods | Permission |
| --- | --- | --- |
| Right-sidebar tab | `sidebar.setTab`, `removeTab`, `openTab`, `setLayout`, `moveTab`, `list` | `ui.panel` (layout calls: `layout`) |
| Status-bar widget | `statusBar.setWidget`, `removeWidget`, `list` | `ui.status` |
| Rail button | `rail.setItem`, `updateItem`, `removeItem`, `setItemLayout`, `configure`, `getLayout`, `list` | `ui.rail` (`list`/`getLayout`: none) |
| Top bar | `topBar.setItem`, `updateItem`, `removeItem`, `setItemLayout`, `configure`, `getLayout`, `list` | `ui.topbar` (`list`/`getLayout`: none) |
| Pane header button | `paneHeader.setAction`, `updateAction`, `removeAction`, `list` | `ui.panes` (`list`: none) |
| Frame style (chrome) | `layout.setChrome`, `resetChrome`, `getChrome` | `appearance` (`getChrome`: none) |
| Editor block | `blocks.registerType`, `unregisterType`, `listTypes`, `insert`, `setData` | `blocks` (`insert`/`setData`: `editor.write`) |
| Page-tree item type | `nodes.registerType`, `unregisterType`, `listTypes`, `create`, `getData`, `setData` | `nodes` (`create`/`setData`: `pages.write`) |
| Canvas card | `canvas.registerCardType`, `unregisterCardType`, `listCardTypes`, `read`, `addCards`, `updateCard`, `removeCards`, `connect` | `canvas` (`read`: `pages.read`; `listCardTypes`: none) |
| Home | `home.listViews`, `createView`, `updateView`, `setBackground`, `addWidget`, `updateWidget`, … | `home` |
| Appearance | `appearance.setTokens`, `styleComponent`, `addCss`, `removeCss`, `reset`, `listLayers`, `setLayer` | `appearance` |
| Databases | `databases.embed`, `addView`, `updateView`, `queryView`, `addProperty`, `updateProperty`, `checkFormula`, … | `databases.read` / `databases.write` |

Everything a plugin contributes belongs to it. Disabling or uninstalling the plugin removes all of it, and none of it can touch another plugin's contributions.

## A sidebar tab

```ts
import { Plugin, register } from "@noteral/sdk";

class Tasks extends Plugin {
  async onload() {
    await this.app.sidebar.setTab({
      id: "tasks",
      title: "Tasks",
      icon: "list-checks",           // any lucide icon name
      html: `
        <div class="n-col">
          <h3>Open tasks</h3>
          <ul class="n-list" id="list"></ul>
          <button class="primary" id="refresh">Refresh</button>
        </div>
        <script>
          async function load() {
            const hits = await noteral.app.search.query({ query: "TODO", limit: 20 });
            list.innerHTML = hits.map((h) => '<li><a data-id="' + h.pageId + '">' + h.title + '</a></li>').join("");
          }
          list.onclick = (e) => e.target.dataset.id && noteral.open(e.target.dataset.id);
          refresh.onclick = load;
          noteral.on("pages:changed", load);
          load();
        </script>`,
      open: true,
    });
  }
}
register(Tasks);
```

`markdown` + `actions` still work for simple panels. Pass `split: true` to open the tab in a new stacked group under the current one. Users can drag tabs between groups. `sidebar.setLayout({ groups: [{ tabs: [...], size: 0.6 }, …] })` arranges them from code. Built-in tab keys are `outline`, `backlinks`, `info` and `assistant`. Contributed tabs are keyed `plugin:<pluginId>:<id>`.

## The view runtime

Every HTML view gets `window.noteral`:

| Member | What it does |
| --- | --- |
| `noteral.props` | What the host passed in. Blocks, nodes and Home widgets get `{ data, … }`. |
| `noteral.app.<ns>.<method>(params)` | The App API, limited to the owner's approved permissions. |
| `noteral.setData(data)` | Saves the view's data. For blocks, nodes and Home widgets it is stored in the document. |
| `noteral.onProps(fn)` / `onTheme(fn)` | Called when the data changes or when light/dark switches. |
| `noteral.on(event, fn)` | App events (`document:changed`, `pages:changed`, …). |
| `noteral.post(name, payload)` | Sends a message to your plugin, which receives it as the `view:message` event. |
| `onMessage(fn)` | Receives `views.post(...)` messages from your plugin. |
| `noteral.open(target)` | Opens a page id, `noteral://page/<id>` or an `https://` URL. |
| `noteral.popover(opts, at)` | Opens an HTML popover anchored to `at`: an element, a rect, `"self"` (this view), `"pointer"`, `"selection"`, `"status:<widgetId>"` or `"block:<id>"`. Resolves with the value the popover closes with. |
| `noteral.menu(items, at)` / `contextMenu(items, event)` | A native menu; resolves with the picked item's id. |
| `noteral.modal(opts)` | An HTML dialog; resolves with its close value. |
| `noteral.close(value)` | Closes the popover, dialog or editor this view is in, returning `value`. |
| `noteral.resize()` | Measures the content again (height, and width in the status bar). |

Views follow the app's theme automatically. Every token (`--bg`, `--text`, `--accent`, `--border`, `--radius-md`, `--font-ui`, …) is defined inside the frame. A small kit is also built in: `.n-card`, `.n-row`, `.n-col`, `.n-grid`, `.n-list`, `.n-chip`, `.n-muted`, `.n-faint`, and buttons with `.primary` / `.ghost`. Height follows the content (it grows and shrinks) unless the surface fills its space (full custom pages, Home widgets).

**Your CSS always wins.** The kit lives in a cascade layer (`@layer noteral`) and uses zero-specificity `:where()` selectors, so any rule you write overrides it, with no `!important` needed. The frame itself is **transparent**: `html` and `body` have no background, and the iframe follows the app's color scheme, so the browser doesn't paint a white or black canvas behind a view. If you want a card, give it a background yourself (`background: var(--bg-elevated)`).

**Surfaces.** `noteral.surface` (also `<html data-surface="…">`) tells a view where it is drawn: `page`, `block`, `sidebar`, `status`, `home`, `panel`, `card` (a canvas card), `popover` or `overlay`. `noteral.fill` is `true` when the view should fill its box. Use them to adapt one view to several places:

```css
html[data-surface="status"] body { font-size: 12px; }   /* the kit is already compact there */
html[data-surface="page"] main { max-width: 960px; margin: 0 auto; }
```

A view's iframe is `sandbox="allow-scripts"` and has a CSP with no network access. It can't reach the app's DOM, storage or the internet. Anything outside the frame goes through `noteral.app`.

## Custom blocks

```ts
await this.app.blocks.registerType({
  type: "counter",
  title: "Counter",
  description: "A number you can bump",
  icon: "plus-circle",
  defaultData: { count: 0 },
  height: 64,
  html: `<button class="primary" id="b"></button>
    <script>
      const paint = () => b.textContent = "Clicked " + (noteral.props.data.count || 0) + "×";
      b.onclick = () => noteral.setData({ count: (noteral.props.data.count || 0) + 1 });
      noteral.onProps(paint); paint();
    </script>`,
});
```

The block shows up in the slash menu under its title. Its data is saved in the page (as a `custom` BlockNote block with `kind` and JSON `data`), so it is exported and synced with the document. `blocks.insert({ type, data })` adds one from code.

## Custom page types

`nodes.registerType({ type, title, icon, html, defaultData, layout })` adds an entry to the **New** menu in the page tree. `noteral.setData` persists an item's data (up to 1 MB). You can use this for boards, timers, sketches, dashboards, or anything that isn't a document.

| `layout` | What the item opens as |
| --- | --- |
| `"full"` (default) | Your view takes the **whole pane**: no title, cover or icon, and one scroll area (yours). `noteral.fill` is `true`. Size your root to `height: 100vh` and scroll inside it. |
| `"page"` | A normal page head (title, icon, cover) with your view under it at its natural height, scrolling with the page. Use this when the item reads like a document. |

```ts
await this.app.nodes.registerType({
  type: "kanban",
  title: "Board",
  icon: "lucide:kanban",
  layout: "full",
  defaultData: { columns: [{ title: "To do", cards: [] }] },
  html: `<style>
      body { margin: 0; height: 100vh; display: flex; gap: 12px; padding: 16px; overflow-x: auto; }
      .col { flex: 0 0 260px; background: var(--bg-sunken); border-radius: var(--radius-md); padding: 10px; }
    </style>
    <div id="board"></div>
    <script>/* render noteral.props.data, save with noteral.setData */</script>`,
});
```

The item's title still shows in the page tree, tabs and search. In a `full` view you can show it yourself from `noteral.props.title`.

## Custom canvas cards

`canvas.registerCardType({ type, title, icon, html, defaultData, width, height, resizable, keepRatio })` adds a kind of card to every canvas. It shows up in the canvas's add menu, and `canvas.addCards` can place one from code. The canvas owns the card's position and size; your view fills the card's box (`noteral.surface` is `"card"`, `noteral.fill` is `true`, `html` and `body` are `height: 100%` with no padding and `overflow: hidden`). The view never resizes the card, so lay it out to fit whatever size the user drags it to.

`noteral.props` for a card:

| Field | Meaning |
| --- | --- |
| `data` | The card's saved data (a JSON object, up to 256 KB). New cards start with `defaultData`. |
| `cardId` | The card's id on the canvas (use it with `canvas.updateCard`). |
| `pageId` | The canvas page the card is on. |
| `width`, `height` | The card's size in canvas units. |
| `color` | The card's color (a tone such as `"blue"` or a hex color), or `undefined` for the default. |
| `selected` | Whether the card is selected. |
| `editable` | `false` when the canvas or the card is locked or read-only. Don't save then. |
| `theme` | `"light"` or `"dark"`. |

`noteral.setData(next)` saves the card's data as one undo step, and `noteral.onProps(fn)` runs when the card is resized, recolored, selected, or its data changes (also after an undo). Defaults: 320 × 220, resizable; sizes are clamped to 80–2000 wide and 60–2000 high. Removing the type with `canvas.unregisterCardType` (or disabling the plugin) leaves a placeholder on each card that keeps its data.

```ts
await this.app.canvas.registerCardType({
  type: "acme.counter",
  title: "Counter",
  icon: "plus",
  width: 220,
  height: 140,
  defaultData: { label: "Count", value: 0 },
  html: `<style>
      body { display: grid; place-items: center; gap: 6px; background: var(--bg-raised); }
      .value { font-size: 36px; font-weight: 600; }
    </style>
    <div class="n-muted" id="label"></div>
    <div class="value" id="value"></div>
    <div class="n-row"><button id="minus">−</button><button id="plus">+</button></div>
    <script>
      const draw = (p) => { label.textContent = p.data.label; value.textContent = p.data.value; };
      const bump = (by) => noteral.props.editable && noteral.setData({ ...noteral.props.data, value: noteral.props.data.value + by });
      plus.onclick = () => bump(1);
      minus.onclick = () => bump(-1);
      noteral.onProps(draw); draw(noteral.props);
    </script>`,
});
```

### Reading and changing a canvas

The `canvas.*` methods act on an open canvas, through the same undo history as the user's own edits. Without `pageId` they use the canvas used most recently; with `pageId` they open that canvas first. Positions and sizes are in canvas units, with `x`/`y` at a card's top-left corner.

| Method | Does |
| --- | --- |
| `canvas.read({ pageId? })` | `{ pageId, title, cards, links }`. Each card has `id`, `type`, `x`, `y`, `width`, `height` and, by kind, `text`, `color`, `pageId`, `url`, `title`, `label`, `cardType`, `data`. |
| `canvas.addCards({ cards, select? })` | Adds cards (`text`, `note`, `shape`, `page`, `link`, `embed`, `image`, `group` or `custom` with a `cardType`) and returns their ids. Cards without `x`/`y` go in a row at a free spot. |
| `canvas.updateCard({ id, patch })` | Changes `text`, `title`, `url`, `label`, `color`, `x`, `y`, `width`, `height`, `locked` or a custom card's `data`. |
| `canvas.removeCards({ ids })` | Removes cards (and the lines attached to them) or lines. |
| `canvas.connect({ from, to, label?, color? })` | Draws a line from one card to another and returns its id. |

```ts
const canvas = await this.app.canvas.read();
const notes = canvas.cards.filter((card) => card.type === "note");
const [summary] = await this.app.canvas.addCards({
  cards: [{ type: "note", text: `**${notes.length} notes**`, color: "yellow" }],
  select: true,
});
for (const note of notes) await this.app.canvas.connect({ from: summary, to: note.id });
```

## Menu items

Plugins can add items to five app menus: `page` (the ⋯ menu in a page header), `tree` (right-click in the page tree), `block` (the block handle menu), `tab` (a tab's context menu) and `status` (right-click on the status bar). Each item runs one of the plugin's commands, which receives a `MenuContext` describing what the menu was opened on.

```ts
this.addMenuItem({
  id: "word-count",
  menu: "block",
  title: "Count words in block",
  icon: "lucide:hash",
  blockTypes: ["paragraph", "heading"],
  run: async ({ pageId, blockId }) => {
    const text = await this.app.editor.getMarkdown({ pageId, blockIds: [blockId!] });
    await this.app.ui.notify({ message: `${text.split(/\s+/).filter(Boolean).length} words` });
  },
});
```

| `MenuContext` field | Set for |
| --- | --- |
| `menu` | Always: which menu it was. |
| `pageId`, `kind` (`page` · `folder` · `database` · `custom`) | Page, tree and tab menus; the page of a block. |
| `nodeType` | When `kind` is `custom`. |
| `blockId`, `blockType` | Block menu. A custom block's type is its registered `type`. |
| `tabKey` | Tab menu. |

Filter where an item appears with `kinds`, `nodeTypes` and `blockTypes`. Set `danger: true` for destructive actions (shown in red). Items can also be declared in the manifest (`contributes.menus`) so they show before the plugin loads. `menus.addItem` / `menus.removeItem` / `menus.list` do the same through the App API, which is what the assistant uses. Needs the `menus` permission.

## Options

Give users settings without building a screen. Declare fields in `contributes.settings` (or at runtime with `this.defineSettings([...])`) and they appear under **Plugins → Installed → Options** (the sliders button on the plugin's row), grouped by `section`, with a *Reset to defaults* button.

```ts
const options = await this.getOptions<{ format: string; notify: boolean }>();
this.onOptionsChange((next, changed) => {
  if (changed.includes("format")) this.refresh(next.format as string);
});
```

Field types:

| Type | Value | Notes |
| --- | --- | --- |
| `toggle` | boolean | |
| `text`, `textarea` | string | `placeholder` |
| `number`, `slider` | number | `min` / `max` / `step` |
| `select` | string | `options: [{ value, label }]` |
| `multiselect` | string[] | `options`, `maxItems`; the default must use option values |
| `list` | string[] | the user adds, removes and reorders entries; `maxItems` (default 50) |
| `color` | `#rrggbb` | |
| `secret` | string | masked with a show button, never exported, no `default` (API keys, tokens) |
| `keybinding` | string | records a shortcut such as `"Mod+Shift+K"` (≤ 40 characters) |
| `date` | `YYYY-MM-DD` | |

Values are saved with the plugin's data, coerced to the field's type, and missing values fall back to `default`. Each change raises the `settings:changed` event. `getOptions` needs `settings.read`.

Users reach the fields from the gear on the plugin's row, its page in Plugins, the command palette (*Configure &lt;plugin&gt;*) and `this.app.settings.openOptions()`. With more than a few fields the screen gets a search box. Its footer resets everything to the defaults and exports or imports the values as a JSON file (secrets stay out of the file).

## Status-bar widgets

```ts
await this.app.statusBar.setWidget({ id: "clock", text: "12:00", icon: "clock", side: "right", order: 5 });
// or a live HTML widget; width is px, "auto" (fits its content), "fill" (takes the free space) or "40%":
await this.app.statusBar.setWidget({ id: "pomodoro", html: "<span id=t>25:00</span><script>…</script>", width: "auto", minWidth: 60 });
// a popup next to the widget, opened and closed by clicking it:
await this.app.statusBar.setWidget({ id: "sync", icon: "cloud", tone: "success", badge: "2", popup: { html: "<h3>Sync</h3>…", width: 280 } });
await this.app.statusBar.updateWidget({ id: "sync", progress: 0.6, text: "60%" }); // merge a change
```

Set `command` on a text widget to run one of your commands when it's clicked. The command receives `{ source: "status", widget, anchor }`, so it can open a popover at `anchor`. See [Status bar widgets and popups](README.md#status-bar-widgets-and-popups) for every option, [Floating overlays](README.md#floating-overlays) and [Custom database property types](README.md#custom-database-property-types).

## Rail buttons

The rail is the narrow strip of buttons on the far left. Its built-in buttons have the keys `builtin:tree` (page tree), `builtin:browser`, `builtin:graph` (graph view), `builtin:today` (today's daily note), `builtin:terminal` (a system terminal tab), `builtin:plugins`, `builtin:settings` and `builtin:workspaces`, in a top and a bottom group. With `ui.rail` a plugin can add up to 6 buttons of its own and move or hide any button:

```ts
// a button that shows one of your sidebar tabs (pressed while it is open; a second click hides the sidebar):
await this.app.rail.setItem({ id: "inbox", title: "Inbox", icon: "inbox", tab: "inbox", badge: 3, tone: "accent" });
// or one that runs a command, or opens a popover beside it:
await this.app.rail.setItem({ id: "timer", title: "Focus timer", icon: "timer", group: "bottom", order: 5, popup: { html: "<h3>Focus</h3>…", width: 260 } });
await this.app.rail.updateItem({ id: "inbox", badge: null }); // merge a change; null removes a field
// move or hide any button, built-in or added (index counts the visible buttons of the group):
await this.app.rail.setItemLayout({ key: "builtin:graph", group: "top", index: 0 });
await this.app.rail.configure({ items: { "builtin:browser": { hidden: true } } });
```

Plugin commands run from a rail button get `{ source: "rail", item, anchor }`. A plugin's layout changes live in its own layer and apply while it runs; the user's own layout always wins. Users right-click any rail button (Move up/down, Move to the other group, Hide, Customize rail…) or use Settings → Appearance → Rail, and Reset puts everything back. Settings can be moved but never hidden, so nobody can lock the user out. `rail.list` shows every button with its group, order, index and whether it is hidden.

## Top bar

The top bar runs across the top of the window. Its built-in items are `builtin:sidebarLeft` (left sidebar toggle), `builtin:search` (the search box), `builtin:assistant` (the AI button, joined to the search box while it directly follows it) and `builtin:sidebarRight` (inspector toggle), on a left, a center and a right side. The window controls and the focus-mode exit button are not items and always show. With `ui.topbar` a plugin can add up to 6 buttons, move or hide any item, and restyle the bar:

```ts
// a button that runs one of your commands (it gets { source: "topBar", item, anchor }):
await this.app.topBar.setItem({ id: "sync", title: "Sync now", icon: "refresh-cw", label: "Sync", side: "right", command: "sync" });
// or one that opens a popover under it, or shows one of your sidebar tabs:
await this.app.topBar.setItem({ id: "inbox", title: "Inbox", icon: "inbox", side: "left", tab: "inbox", badge: 3, tone: "accent" });
await this.app.topBar.updateItem({ id: "inbox", badge: null }); // merge a change; null removes a field
// move or hide any item, built-in or added (index counts the visible items of the side):
await this.app.topBar.setItemLayout({ key: "builtin:assistant", side: "right", index: 0 });
// several items and the bar's look in one call:
await this.app.topBar.configure({
  items: { "builtin:search": { side: "left", order: 15 }, "builtin:sidebarRight": { hidden: true } },
  height: 38, background: "var(--bg-raised)", border: "var(--border)", search: "compact",
});
await this.app.topBar.configure({ reset: true }); // back to the default top bar
```

`configure` takes the style fields of the `topbar` chrome region (below) next to `items`. Users right-click the top bar for Move left/right, Move to, Hide, the hidden items and Reset top bar.

## Pane header buttons

Every pane has a header: its tab strip, then the split, maximize and ⌄ menu buttons. With `ui.panes` a plugin can add up to 6 buttons there, either beside the action buttons (`slot: "actions"`, the default) or at the end of the tab strip after the + button (`slot: "tabs"`):

```ts
await this.app.paneHeader.setAction({ id: "reading", title: "Reading mode", icon: "book-open", command: "toggleReading" });
await this.app.paneHeader.setAction({ id: "stats", title: "Page stats", icon: "chart-bar", slot: "tabs", panes: "focused", popup: { html: "…", width: 260 } });
await this.app.paneHeader.updateAction({ id: "reading", active: true });
```

A command gets `{ source: "paneHeader", item, anchor, paneId, tabId, pageId? }`, and a popover's `noteral.props.data` gets the same `paneId`, `tabId` and `pageId`, so you know which pane was clicked. `panes: "focused"` shows the button only on the focused pane.

## Frame styles (chrome)

Every part of the app frame can be restyled from CSS variables through one method, `layout.setChrome({ region, style })`. Values are checked: lengths are px numbers (or `"12px"`) within a range, colours are hex, `rgb()`/`hsl()`, `var(--token)`, `color-mix()` or a CSS colour name, and switches take one of a few words. Unknown fields or values out of range are errors; nothing is written as raw CSS.

| Region | Fields |
| --- | --- |
| `app` | `background`, `panelGap` (0-24) |
| `topbar` | `height` (28-80), `background`, `border`, `color`, `paddingX` (0-48), `gap` (0-32), `itemGap` (0-24), `searchWidth` (160-800), `search` (`full` \| `compact`) |
| `paneHeader` | `height` (28-72), `background`, `inactiveBackground`, `border`, `paddingX` (0-32), `gap` (0-24), `actions` (`always` \| `hover` \| `hidden`) |
| `tabs` | `height` (20-48), `minWidth`, `maxWidth`, `radius` (0-16), `fontSize` (9-18), `gap`, `color`, `background`, `hoverBackground`, `activeColor`, `activeBackground`, `activeBorder`, `indicatorColor`, `indicator` (`none` \| `top` \| `bottom`), `icons` (`show` \| `hidden`), `close` (`auto` \| `always` \| `hidden`), `newTab` (`show` \| `hidden`) |
| `sidebarHeader` | `height` (28-72), `background`, `border` |
| `leftSidebar` | `background`, `border`, `frame`, `radius` (0-24) |
| `rightSidebar` | `background`, `border`, `radius` (0-24) |
| `rail` | `width` (40-96), `background`, `buttonSize` (24-56), `gap` (0-24), `iconColor`, `activeBackground`, `activeColor`, `indicator` (`show` \| `hidden`) |
| `statusBar` | `background`, `color`, `border` (height, padding, font size and gap: `statusBar.configure`) |

```ts
await this.app.layout.setChrome({ region: "tabs", style: { height: 26, radius: 4, indicator: "bottom", close: "always", icons: "hidden" } });
await this.app.layout.setChrome({ styles: { rail: { width: 48, buttonSize: 32 }, paneHeader: { height: 38, actions: "hover" } } });
await this.app.layout.setChrome({ region: "tabs", style: { radius: null } }); // null clears a field
await this.app.layout.resetChrome({ region: "tabs" }); // or resetChrome() for every region
const { styles, own, regions } = await this.app.layout.getChrome(); // in effect, yours, and every field with its range
```

Like other appearance changes, a plugin's frame styles live in its own layer: they apply while it runs and revert as soon as it is disabled or uninstalled. The assistant writes its chat layer (or the user's settings with `layer: "base"`). `replace: true` replaces a region's fields instead of merging them.

## Home

Home views are grids of widgets on a background. With `home`, a plugin can create a view (`createView`), change its layout (`updateView`, including view-level `css`), set the background (presets, a solid color or a gradient), and add widgets. Widget types include notes, clocks, quick links, pages and an `html` widget, which is a view like the ones above and can persist its data. `home.widgetTypes()` lists them all.

## Appearance layers

Style changes are stored as **layers**. The user sees each one as a customization in the plugin manager (*Plugins → Installed* and *Plugins → Created*), where it can be inspected, turned off, renamed, exported or removed. A plugin's tokens, component styles and CSS go into its own layer, `plugin:<id>`, which is removed when the plugin is uninstalled.

```ts
await this.app.appearance.setTokens({ light: { accent: "#2f6f5e" }, dark: { accent: "#7cc4ae" } });
await this.app.appearance.styleComponent({ component: "sidebar", rules: { background: "var(--bg-sunken)" } });
```

`appearance.listTokens()` and `appearance.listComponents()` return the names you can target.

## Databases

Everything about a database is addressed by **name**: properties, options and view settings take the names the user sees (ids work too), and reads return names.

**Embedding.** `databases.embed({ pageId, databaseId?, title?, properties?, view?, position?, blockId? })` puts a database block in a page. With `databaseId` it links an existing database (any database in the workspace); without it, it creates a new database inside the page. `position` is `start`, `end` (default), `before` or `after` a `blockId` (or `anchor` text). It works whether or not the page is open. In the Markdown that `pages.get`, `pages.read` and `editor.getMarkdown` return, an embedded database is a line `<!-- database:<id> Title -->` and a custom block is `<!-- block:<blockId> kind -->`. Keep those lines when you write the Markdown back and the blocks survive; move them to move the blocks, delete them to remove them. A new `<!-- database:<id> -->` line also embeds that database.

**Views.** `addView` / `updateView` take `type` (`table`, `board`, `list`, `gallery`, `calendar`, `chart`, `graph`, `custom`) and only the settings you pass:

- `filters` + `filterMode` (simple rules) and `advanced` (`{ mode: "and" | "or", items }`, where items are rules `{ property, op, value }` or nested groups, up to 4 levels). Both apply together. Date rules accept ISO dates, relative dates (`@today`, `@weekAgo`, …) and `within` ranges (`pastWeek`, `thisMonth`, …).
- `groupBy` on boards (select, multi-select, status, checkbox) and on tables, lists and galleries (any property), with `hiddenGroups`, `collapsedGroups`, `hideEmptyGroups`, `colorColumns`.
- `show` / `hide` / `order` / `widths` / `calcs`, `rowNumbers`, `wrap`, `showIcons`, `cardPreview`, `cardSize` (`small`, `medium`, `large`), `showFilterBar`, `limit` (rows before *Load more*), and `openIn` — where a row opens: `modal` (default), `side`, `tab` or `current`.
- `chart` for chart views: `{ kind, x, dateBucket, aggregate, y, series, stacked, normalize, cumulative, sort, limit, omitEmpty, smooth, labels, legend, grid, palette, height, goal, yMin, yMax, format, title }`. `kind` is bar, column, line, area, pie, donut, scatter, funnel, radar, heatmap or number; `aggregate` is count, countValues, countUnique, sum, average, median, min or max (the last five need a numeric `y`). `x` can also be `createdTime` or `lastEdited`. Passed fields merge into the current chart.
- `graph` for graph views, where each row is a node: `{ relations, pageLinks, outside, colorBy, sizeBy, groupBy, label, labels, orphans, arrows, spacing, height }`. Edges come from the `relations` listed (relation property names; default all of them) and, with `pageLinks` (default true), from links and @-mentions between row pages; `outside` (default true) adds related pages from other databases as extra nodes. `colorBy` and `groupBy` take a select, multi-select or status property (`groupBy` turns each option into a hub node); `sizeBy` is `connections` (default), `uniform` or a number property; `labels` is `auto`, `all` or `none`; `orphans: false` hides unconnected rows; `spacing` is 0.5–2 and `height` (240–900 px) applies inline. Passed fields merge into the current settings, and `getView` returns property names.
- `custom` for custom views: `{ html, height? }`, a fully custom HTML/CSS/JS view in a sandboxed frame. Its script reads `window.noteral.database`:

```js
const db = window.noteral.database;
// db.schema, db.view, db.rows — rows have id, title, icon, values (by property name) and cells (display text)
db.onChange((data) => render(data.rows));    // called with fresh { schema, view, rows } when the database changes
db.openRow(rowId);                            // open a row
await db.setValue(rowId, "Status", "Done");   // change one value (by property name)
await db.addRow({ Name: "New", Status: "Todo" });
```

`getView` returns every setting with property names, and `queryView` reads rows the way a view shows them (plus optional extra `filters`, `advanced`, `sorts`, `search`).

**Formulas.** A property of type `formula` computes its value from the row: `addProperty({ databaseId, name: "Left", type: "formula", formula: 'dateBetween(prop("Due"), now(), "days")', format?, dateFormat? })`. Refer to properties with `prop("Name")`. Formulas are checked when saved; an error names the problem and the offending part. `checkFormula({ databaseId, formula })` tries one without saving and returns its result type and sample values, and `formulaFunctions()` lists every function, one per line. Row reads include formula results (with `errors` per row when one fails); setting a formula value is an error. Renaming a property updates the formulas that use it, and `updateProperty({ type: "formula", formula })` turns an existing property into a formula.

## Testing before you ship

`plugins.test({ manifest, code, styles })` runs a plugin in a throwaway frame and reports `{ ok, error, logs, contributions }` without installing it. `plugins.logs({ id })` returns a running plugin's recent console output and errors. The assistant runs every plugin it writes through `plugins.test` before installing it, and it fixes and retries when the test fails.

# Assistant

The assistant is an AI chat in the right sidebar (**Ctrl/⌘ J**, or the chat icon in the top bar). It reads and edits your notes, searches and reads the web, and in Creator mode it changes the app itself: theme, layout, component styles, preferences, and new plugins. It uses the same App API as plugins, so anything the [SDK](sdk/api-reference.md) can do, the assistant can do, within the limits of its mode.

## Providers

Connect a model under **Assistant → Settings** (the sliders icon). You bring your own key, or run a model locally:

| Preset | Notes |
| --- | --- |
| Anthropic | Claude models via the Messages API |
| OpenAI | Chat Completions API |
| Google Gemini | AI Studio keys include a free tier |
| OpenRouter | Hundreds of models behind one key, including free `:free` models |
| Groq, Mistral, DeepSeek, xAI, Together AI | OpenAI-compatible endpoints |
| Ollama, LM Studio | Local, free, private; no key |
| Custom | Any OpenAI-compatible server (set the base URL, e.g. `http://localhost:8000/v1`) |

- Keys are stored only on this computer, in `<data dir>/ai/providers.json` (file mode `0600`). The UI only ever sees a hint (`sk-…a1b2`), never the key.
- Requests go from the app's backend straight to the provider. Noteral has no server in between.
- **Load models** asks the provider for its model list and shows it as a list in the provider editor. Click a model to make it the default. Its pencil opens **model options**: display name, context window, max reply tokens, temperature, whether it reads images and PDFs (*Auto* guesses from the model id), which thinking levels the picker offers, and whether it shows in the model picker. *Reset* goes back to the detected values. You can also add any model id by hand.

## Modes

The three-way switch in the composer decides which tools the model gets. The model can't call a tool that isn't sent to it, and the host checks the tier again on every call.

| Mode | Tools | Use it for |
| --- | --- | --- |
| **Ask** | read-only: pages, blocks, selection, databases, search, backlinks, layout and appearance info, web search/fetch | questions, summaries, research |
| **Edit** | Ask + content: write and restructure pages, insert/replace blocks, create and fill databases, open and close pages | drafting, rewriting, reorganizing |
| **Creator** | Edit + app: theme tokens, component styles, custom CSS, layout, preferences, commands, workspaces, **create plugins** | making Noteral yours |

### Switching mode from the chat

When you ask for something the current mode can't do, for example "add this to the page" in Ask mode or "make a plugin for it" in Edit mode, the assistant calls `assistant.switchMode({ mode, reason })`. A *Change mode?* card shows its reason and what the new mode allows. **Switch to Edit** (or Creator, or Ask) moves the chat, and the composer's mode switch, to that mode. The new tools are sent from the next step, and the assistant carries on with the task in the same reply. **Stay** (or **Esc**) keeps the mode, and the assistant works within it. A tool refused for the mode tells the model to ask for the switch rather than give up.

### Approvals

Under *Settings → Behaviour → Ask before*:

- **Destructive actions only** (default): moving pages to the trash, switching or creating workspaces, resetting the appearance, and installing a generated plugin wait for an approval card in the chat.
- **Every change**: every non-read call waits for approval. *Allow for this chat* skips the question for that tool until you start a new chat. Destructive actions always ask.

### Step limit

A reply may take up to *Max steps* tool-call rounds (default 24). When it reaches that limit and still isn't done, it doesn't stop on its own. A *Keep going?* card asks first. **Continue** allows another *Max steps* rounds. **Don't ask again** keeps going without asking for the rest of the chat. **Stop here** (or **Esc**) ends the reply, and **Retry** or "continue" picks it up later from the last finished step.

Press **Esc** or the stop button to stop at any point. Tools that haven't run are marked as not run, and nothing half-finished is retried.

The approval card names the action in plain words, shows its arguments as fields (with the raw JSON one click away), and is drawn in red for destructive calls. **Allow**, **Always in this chat** and **Decline** are all one click; **Esc** declines. While a card is waiting, the reply's header says *Waiting for you*.

## How a reply reads

Work and answer are kept apart:

- **Timeline.** Thinking, tool calls and agents appear as steps in one compact timeline at the top of the reply, each one sliding in as it starts. Runs of the same tool are folded ("Read 5 pages", "Searched notes 3 times"). The header shows a live label and timer while the assistant works, then collapses to *Worked for 42s · 9 steps · 2 agents · 11 sources*. Click it to reopen. Long runs show the latest six steps with an *earlier steps* toggle, and each step opens to show its arguments and result.
- **Thinking.** A live thinking step streams the last lines of the model's reasoning with its own timer. Before the first token there is a small thinking loader.
- **Answer.** The final text is rendered on its own as Markdown (tables, code, links), below the timeline.
- **Changes.** If the reply changed anything (pages created, blocks rewritten, styles set, plugins installed), a *Changes* list follows the answer, with links to the pages it touched.
- **Files.** When you ask for a file (a CSV export, a script, an SVG, a zip…), the assistant hands it over with `assistant.showFiles`, and each file appears as a card under the answer: type, size, an **open** button and **Download**. Click a card to preview the file in the file viewer. Several files form one group with **Download all as zip**. See [Files and the sandbox](#files-and-the-sandbox).
- **Sources.** Every web page the assistant searched or read is listed as a source card (pages it actually read come first), with the site and title. Search steps show the hosts as chips.

### When a request fails

- **Automatic retry.** If a stream fails for a passing reason (connection lost or timed out, provider rate-limited, overloaded or returning a 5xx, or a stream that ends empty), the same request is sent again after *Seconds between retries*, up to *Retry failed requests* times. The reply shows the countdown ("Connection lost — retrying in 8s (retry 1 of 3)") with **Retry now**; **Stop** cancels the wait. Stopping, bad requests (400/401/403/404, invalid keys, context too long, blocked content) and the output limit are never retried. Sub-agents and compaction summaries retry the same way.
- **Retry.** When a reply failed or was stopped after finishing some steps, **Retry** continues from the last step: finished tool calls and the text and thinking before them are kept, the failed step (and any calls that never ran) is dropped, and the model picks up from there. **Start over** (or **Regenerate**, when there is nothing to keep) runs the reply again from your message. `/retry` continues when it can.

## Files and the sandbox

Every chat has its own sandbox folder, `<data folder>/ai/sandboxes/<chat id>/`, where the assistant can make, unpack and convert files without touching your notes or anything else on your computer. It is deleted with the chat. Files you attach to a message are copied into `uploads/` there, so "unzip the file I attached" or "turn this CSV into JSON" works directly.

**Commands.** `sandbox.run({ command, stdin?, shell?, timeout? })` runs a command line with the chat's folder as its working directory, and `sandbox.write({ path, content, encoding? })` writes a file (text, or base64 for binary). `sandbox.run` has two shells:

- **System** (`shell: "system"`, the default when your computer has a shell): your real shell — `$SHELL` (bash, zsh, dash…) or `/bin/sh -c` on Linux and macOS, PowerShell (or `cmd` when it is missing) on Windows. Every program you have installed works, and the network is on, so the assistant can `curl` or `wget` files, `git clone` a repository, or install packages *into the folder*: `python3 -m venv .venv && .venv/bin/pip install pandas`, `pip install --target lib …`, `npm install …`, a downloaded binary in `bin/`. The command runs non-interactively (no terminal, no prompts), its output streams into the reply while it runs, and it stops after 10 minutes unless the assistant sets `timeout` (up to an hour). **Stop** ends it and everything it started.
- **Built-in** (`shell: "builtin"`): commands built into Noteral. No program on your computer is started, there is no network, and a path can never leave the folder (absolute paths, `..`, and links that point outside are refused, and archives can't unpack outside it). They work the same on every system and need no approval, so the assistant uses them for quick looks at files.

**How the system shell is held to the folder.** `HOME`, `TMPDIR` and the package-manager caches (pip, npm, yarn, Go, Cargo…) point inside the folder (in `.home/` and `.tmp/`, which the file viewer doesn't list). Environment variables that look like tokens, keys or passwords, your provider API keys, the SSH agent and session buses are not passed on. Beyond that it depends on the system:

| System | Confinement |
| --- | --- |
| Linux with [bubblewrap](https://github.com/containers/bubblewrap) (`bwrap`) installed | The command sees the whole system read-only, with your home folder, mounted drives (`/media`, `/mnt`), Noteral's data folder and any workspace folders hidden, and `/tmp` empty. Only the chat's folder can be written. Programs in `~/.local/bin`, `~/.cargo/bin`, `~/go/bin` and similar stay usable (read-only). `sudo` and system-wide installs fail. |
| macOS | `sandbox-exec` with a profile to the same effect: writes only inside the chat's folder, your home folder and Noteral's data unreadable. |
| Linux without bubblewrap, Windows, others | **Not confined.** The command runs with your user account's full access to files; only the working directory and the environment point at the folder. The approval card says so in red. |

**Approval.** Before each system command, the reply shows a card with the command, the folder it runs in and the confinement line, with **Run**, **Always in this chat** and **Decline** (Esc). *Settings → Assistant → Behaviour → Commands on your computer* picks *Ask before each command* (the default), *Run without asking*, or *Built-in commands only* (the assistant isn't offered the system shell at all). Built-in commands and `sandbox.write` never ask.

The built-in commands:

- Files: `ls`, `tree`, `find`, `stat`, `du`, `file`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `rmdir`, `cd`, `pwd`
- Text: `cat`, `read` (line ranges), `head`, `tail`, `wc`, `grep`, `sort`, `uniq`, `cut`, `tr`, `replace`, `diff`, `echo`, `seq`, `write`, `append`, `tee`
- Archives: `zip`, `unzip` (`-l` to list), `tar` (`-c`/`-x`/`-t`, `-z` for gzip), `gzip`, `gunzip`
- Data: `csv2json`, `json2csv`, `json` (pretty-print or pick a path), `base64`, `xxd`, `sha256sum`, `md5sum`
- `help` lists them all with their options.

Pipes (`|`), `&&`, `||`, `;`, redirection (`>`, `>>`, `<`), quotes and globs (`*.csv`) work, and a built-in command stops after two minutes. Output is capped at 48 KB per command on either shell (the start and the end are kept). A single file can be up to 100 MB, and a chat can hold up to 10,000 files and folders for the built-in commands; there is no limit on the folder's total size. When a limit is hit, the error says which one, so the assistant can clean up and continue.

Sandbox tools are offered in every mode. They appear in the reply's timeline as terminal steps with the command and its output; system commands carry a *system* tag, and the files a command added, changed or removed are listed under it.

**Handing files over.** `assistant.showFiles` takes either inline files (`{ name, content, encoding, mimeType, description }`, up to 8 MB each) or sandbox paths (`{ path, description }`, any size within the limits; a folder is handed over as a zip). Up to 10 files per call.

**Downloads.** **Download** opens the save dialog in your Downloads folder (on Linux, the `XDG_DOWNLOAD_DIR` from `~/.config/user-dirs.dirs` when it is set). After saving, the card shows where the file went and **Show in folder**.

**The file viewer.** The folder button in the panel header (with a file count) and the open button on every card open the viewer: the sandbox as a tree on the left (the reply's inline files on top) and tabs for up to 12 open files. Only the assistant runs commands; the viewer is for looking at, adding, downloading and deleting files. It previews:

- text and code with line numbers and syntax highlighting; Markdown rendered or as source
- images and SVG (fit or actual size), PDF, audio and video
- CSV and TSV as a table with a filter, JSON as a collapsible tree
- zip and tar archives as a listing; open a file inside without unpacking it
- HTML in an isolated frame, without scripts unless you turn them on, and never with network access or access to Noteral
- anything else as hex

Every file has search (Ctrl+F), wrap, copy and download, and a footer with its type, size and lines. You can drop files from your computer onto the viewer to add them to `uploads/`, download or delete any file or folder from the tree, download everything as one zip, show the folder in your file manager, or empty the sandbox.

## Sub-agents

For broad research the assistant can start **sub-agents** with `agents.run({ title, task })`. Each agent is a separate, read-only run of the same model with its own short context: it can read and search your pages and databases and use the web, but it can't change anything, open UI or ask you questions. Several agents run at the same time (up to *Run at once*, default 4), and each appears in the timeline as a card with its title, timer, current activity and progress. When they finish, the assistant combines their reports into one answer. Agents are limited to 12 steps each.

## Editing what's already there

The assistant changes existing things with small find-and-replace edits instead of rewriting them:

- **Pages**: `pages.edit({ pageId, edits: [{ find, replace, all? }] })`. Only the blocks an edit touches are replaced in an open page; the rest keep their ids, and one undo reverts the edit.
- **Things it built**: `source.list` lists the HTML/CSS behind sidebar tabs, status widgets, block and page types, Home widgets and views, CSS snippets and component styles. `source.get` reads one (or a line range), and `source.edit` patches it.
- **Plugins**: `plugins.edit({ id, file: "code" | "styles", edits })` patches a plugin's code, tests it in the sandbox, bumps the patch version and reinstalls it after your approval. `plugins.edit({ id, name, categories, icon, color, keywords })` changes its name and how it shows in Plugins (up to 3 categories, a Lucide icon name or `emoji:…`, a `#rrggbb` colour, up to 12 search keywords). Details alone are saved in place: the id and version stay the same and nothing is reinstalled. Only plugins made by the assistant or installed from a file can be edited or renamed.

Each `find` must match once (whitespace differences are tolerated). If any edit misses, nothing changes and the error points at the closest line.

**Databases** take rows in bulk: `databases.addRows` adds up to 500 rows in one transaction, and `databases.updateRows` changes up to 500 rows in one call.

**Databases in pages**: `databases.embed` adds a database to a page, either a link to an existing database or a new one created inside the page. When the assistant reads a page, an embedded database appears as a `<!-- database:<id> Title -->` line (custom blocks as `<!-- block:<id> kind -->`), so edits keep them in place. The assistant can also build chart, graph and custom views, nested and/or filters, formula properties (checked before they are saved) and choose how rows open; see [Databases](plugins/ui.md#databases).

## Token efficiency

- **Tools on demand** (*Settings → Behaviour → Load tools on demand*, on by default). Each request sends a small core set of tools for the mode (reading, editing, databases, web, source) plus `tools.load`. The system prompt lists the rest as a one-line-per-namespace catalog, and the model loads what it needs ("home", "databases.addView"). Loaded tools stay for the rest of the chat. In Creator mode this sends roughly a quarter of the tool schema.
- **Lean history.** Long tool results from earlier turns are cut to their first 1,200 characters, with a note that the model can call the tool again. Images and PDFs are only resent for the last three messages. The saved chat keeps everything.
- **Prompt caching.** On Anthropic, the system prompt, tools and the conversation so far are marked cacheable, so each step re-reads them at the cache rate.
- **Auto-compact** (*Settings → Behaviour*, default **80%**). When a chat fills that share of the model's context window, the messages before your latest one are summarized in place. A divider (*Auto-compacted 14 messages*) marks where it happened and opens to show the summary. Only the summary and later messages are sent from then on. `/compact` or *Compact chat* does the same by hand. Set the switch off to disable it.

Independent read-only tool calls in one turn (several page reads, searches) also run in parallel; anything that changes the app runs one at a time, in order.

## Many chats at once

A reply keeps running when you switch to another chat or start a new one, so several chats can work at the same time. *History* marks chats that are working or waiting for you.

The **ledger** button in the panel header (a badge counts other running chats) opens:

- **Running**: every chat that is working, with buttons to open or stop it,
- **This chat**: steps, changes, agents and sources so far, time spent and tokens used,
- the agents it ran and the last changes it made.

The context ring in the composer opens a **context window** breakdown: a segmented bar for the system prompt, your messages, replies, tool results, mentions and the draft, how much is free, and *Compact chat*.

### Creator mode and plugins

In Creator mode the assistant can build interface as well as change settings: right-sidebar tabs (stacked in split groups), status-bar widgets, custom editor blocks, custom page types in the tree, Home views with HTML widgets and custom CSS, database views, filters, sorts and properties. These are the same methods plugins use, described in [Extending the interface](plugins/ui.md).

While it writes plugin code, the assistant looks things up with `plugins.docs`: sections of the [plugin guide](plugins/README.md) by topic, any method or namespace in the API reference (including plugin-only ones such as `storage`, suggesters and popovers, which it has no tools for) and the API's type definitions. The guide is built into the app from `docs/plugins/*.md` by `scripts/build-sdk.mjs`, so it always matches the SDK version.

When it writes a plugin with `plugins.create`, the assistant first runs it in a throwaway sandbox with `plugins.test`. If it throws or logs errors, the assistant reads the error, fixes the code and tests again. After installing, it checks the plugin's start-up health and reads `plugins.logs` when something fails. You see the name, permissions and size in an approval card. Approving installs it as **Made by assistant**.

### Customizations are plugins

Every chat writes its appearance and interface changes into its own customization (a **layer**, `chat:<id>`): tokens, component styles, CSS snippets, sidebar tabs, status widgets, block and page types. Each one is listed in the plugin manager as a plugin, next to the plugins the assistant wrote, under *Plugins → Installed* (everything) and *Plugins → Created* (what you and the assistant made). A plugin's own appearance layer (`plugin:<id>`) is part of that plugin and is not listed separately. Each customization has the same row and page as a plugin:

- a switch to turn it off and on without losing it,
- **Edit details**: name, icon (a Lucide icon, an emoji or an uploaded image), colour and up to 3 categories. The assistant can set them too, with `appearance.setLayer({ id, name, icon, color, categories })`. Without categories, Plugins places it by what it changes (tokens and styles under *Themes & appearance*, block types under *Blocks & editor*, and so on),
- **Export**, which saves it as a `.json` file. *Install from file* takes that file back (it asks first and replaces a customization with the same id),
- **What it changes**: token swatches, each component style and CSS snippet (each can be toggled or removed), and what it added to the interface,
- **Remove**.

Plugins have **Export** too. It saves a `.zip` (`<id>-<version>.zip`) that *Install from file* installs again; your saved plugin settings are not included. Plugins the assistant made, or that you installed from a file, also have **Edit details** (name, icon or image, colour, categories and keywords). `appearance.reset` (always confirmed) clears a customization or everything.

## The composer

- **@ mentions**: type `@` (or press the @ button) to attach the open page (listed first), other open tabs, any page, database or row, or the current selection. Mentioned content is sent with the message as context. You can also drag things onto the chat to mention them: pages from the tree, tabs, sidebar tabs, editor blocks (the six-dots handle), and database rows or cards.
- **Files**: the **+** button (or paste, or drag from your computer) attaches images, PDFs and text or code files, up to 8 per message. Images are downscaled to 1568 px. Text files are sent as text. Images and PDFs go to the model as native image/document parts. If the model can't read them (see its options), only their names are sent and the chip shows a warning.
- **/ commands**: `/new`, `/retry`, `/compact` (summarise the chat so far, in place), `/model`, `/think <level>`, `/web`, `/history`, `/settings`, `/ask`, `/edit`, `/creator`, and prompt shortcuts such as `/summarize`, `/explain`, `/todos`, `/fix`, `/rewrite`, `/translate <language>`, `/outline`, `/table`, `/theme`, `/plugin`, `/widget`, `/home`.
- **Model and thinking**: the model button shows just the model name (the provider is in its tooltip and menu). The thinking chip next to it picks a level (Auto, Off, Low, Medium, High, Max) from the ones the model supports. It is sent as adaptive thinking + effort for current Claude models, a thinking budget for older Claude and Gemini 2.5, `thinkingLevel` for Gemini 3, and `reasoning_effort` for OpenAI reasoning models.
- **Context ring**: shows how much of the model's context window the chat uses, from the provider's own token count plus an estimate for anything added since. Click it for the numbers and a *Compact chat* button.
- **Questions**: with `ui.ask`, the assistant can stop and ask you to choose between options (or type an answer) inside the chat, and then continue. For several decisions it sends them together as rounds (`questions`, up to 8). The card steps through them one at a time with a progress indicator, **Back**, **Skip** (this question) and **Skip all**, then sends every answer in one go. The assistant chooses how many rounds to ask.

## Web search and fetch

Both are free and need no API key:

- **`web.search`** queries DuckDuckGo (HTML, then Lite) and falls back to Wikipedia. It returns titles, URLs and snippets, and the reply lists them as sources.
- **`web.fetch`** downloads a page and extracts the readable text as Markdown (title, description, headings, lists, links), truncated to a character limit. JSON and plain text pass through.
- Both refuse localhost and private network addresses. Turn web access off with the globe button in the composer; the web tools are then not sent to the model at all.

## Settings

| Setting | Default | |
| --- | --- | --- |
| Web access | on | Sends `web.search` / `web.fetch`. |
| Sub-agents | on | Lets the assistant use `agents.run`. |
| Run at once | 4 | How many agents and parallel reads run together (1–8). |
| Max steps | 24 | Tool-call rounds per reply before the assistant asks whether to keep going (another round of the same size each time you allow it). |
| Max output tokens | 8192 | Per step. |
| Temperature | provider default | |
| Auto-compact | 80% | Summarize older turns when the context is this full (50–95%, or off). |
| Retry failed requests (`retries`) | 3 | Automatic retries when a request fails for a passing reason (0–10, 0 = off). |
| Seconds between retries (`retryDelay`) | 10 | Wait before each automatic retry (1–120). |
| Load tools on demand | on | Core tools + `tools.load` instead of every tool on every request. |
| Custom instructions | – | Appended to the system prompt in every mode. |

Per-model options (context window, max reply, temperature, files, thinking levels, visibility) live in each provider's model list. See [Providers](#providers). A model's max reply and temperature override the global values.

Chats are saved as JSON in `<data dir>/ai/chats/` and listed under *History*.

## For developers

The assistant is built on the SDK spec, so it never needs its own copy of the API:

- `frontend/src/sdk-host/spec.ts` declares every method once: name, summary, JSON-schema params, return type, permission, `tier` (`read` | `content` | `app`), `callers` (`plugin`, `assistant`) and `confirm`.
- `frontend/src/assistant/tools.ts` turns the methods for a mode into tool definitions. The wire names replace `.` with `__` (`pages.create` → `pages__create`). It runs each call through `callMethod(..., { caller: "assistant" }, { tiers })`, the same path plugins use, without the permission layer but with the tier check.
- **Adding a method to `spec.ts` and `handlers.ts` makes it a plugin API and an assistant tool at once.** `assistant/protocol.test.ts` fails if a method has no handler, a handler has no spec, or a wire name breaks provider naming rules.
- `frontend/src/assistant/protocol.ts` builds request bodies and parses SSE for the three wire formats: OpenAI Chat Completions (also used by every OpenAI-compatible preset), Anthropic Messages (with prompt caching on the system prompt and tools), and Gemini `streamGenerateContent`. The Go side (`internal/ai`) only authenticates, streams raw SSE lines to the UI as `ai:stream` events, and supports cancellation, so adding a provider is mostly a parser change.
- The system prompt (`assistant/prompt.ts`) states the mode's rules, the workspace and open page, and in Creator mode a guide to the appearance tokens and the plugin shape.

### Agents writing code for Noteral

Point coding agents at [`docs/sdk/llms.txt`](sdk/llms.txt) (index plus every method, one line each) or [`docs/sdk/llms-full.txt`](sdk/llms-full.txt) (all guides and the full reference in one file). Both are generated by `npm run plugins:build` from the spec, so they always match the app.

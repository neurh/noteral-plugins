# Noteral plugins

The community plugin hub for [Noteral](https://github.com/neurh), a local-first notes app.

- **[`registry/community-plugins.json`](registry/community-plugins.json)**: the plugin list that every Noteral's **Plugins → Community** tab reads.
- **[Developer docs](docs/plugins/README.md)**: writing plugins, the manifest, extending the interface, publishing.
- **[API reference](docs/sdk/api-reference.md)**: every method, event, permission and type. For coding agents, [`llms.txt`](docs/sdk/llms.txt) and [`llms-full.txt`](docs/sdk/llms-full.txt).
- **[`sdk/`](sdk)**: the TypeScript SDK types and the `noteral-plugin` CLI.
- **[`examples/`](examples)**: a starter and two complete plugins.

## Publish a plugin

You need Node 18+ and the [GitHub CLI](https://cli.github.com) (`gh auth login`).

```sh
git clone https://github.com/neurh/noteral-plugins
node noteral-plugins/sdk/cli/noteral-plugin.mjs init my-plugin --github   # new public repo with a working plugin
cd my-plugin
npm run build && npm run check     # build, then validate with the store's rules
npm run release                    # GitHub Release with manifest.json + main.js
npm run submit                     # once: opens the pull request that lists it here
```

After it's listed, each `npm run release` reaches users as an update. You don't need another pull request. You can also submit without the command line, through the [submission form](https://github.com/neurh/noteral-plugins/issues/new?template=plugin-submission.yml).

The full guide is [docs/plugins/publishing.md](docs/plugins/publishing.md).

## Build a plugin with an AI agent

Paste this prompt into any coding agent (Claude Code, Cursor, Codex, Copilot, …). Replace the first line with what you want; keep the rest. It points the agent at the full SDK reference and the store's rules, so the plugin it writes passes `npm run check` the first time.

```text
Build a Noteral plugin that: <describe what it should do, where it appears, and when it runs>.

How to work:
1. Read the whole SDK reference first, and follow it over anything you remember:
   https://raw.githubusercontent.com/neurh/noteral-plugins/main/docs/sdk/llms-full.txt
   Use only the methods, events and permissions it lists. Never guess an API.
2. Clone https://github.com/neurh/noteral-plugins (it has the SDK types, the CLI and examples/),
   then scaffold the plugin with its CLI:
     node noteral-plugins/sdk/cli/noteral-plugin.mjs init <plugin-folder> --yes --name "<Plugin Name>"
   Look at noteral-plugins/examples/ for complete plugins to copy patterns from.
3. Write the code in src/main.ts. Ask for the fewest permissions that work, and list every one
   in manifest.json. Clean up in onunload() whatever the SDK does not remove for you.
4. Run `npm run build`, then `npm run check`. Fix every error and warning, and repeat until
   both pass cleanly.
5. Tell me in a few lines what the plugin does, each permission it asks for and why, and how
   to use it in Noteral.

Then, when I ask:
- "Give me the file": zip manifest.json and main.js (and styles.css if there is one) into
  <plugin-id>.zip, and tell me where it is. I'll install it with Plugins → Install from file.
- "Publish it": make sure `gh auth status` works, create the public GitHub repo if there isn't one
  (`init --github`, or `gh repo create`), then run `npm run release`, then `npm run submit` to
  open the pull request that lists it in the store. Report the release and pull request links.
  Publishing is outward-facing: confirm with me before each of these steps.
```

The agent can also skip the CLI and hand you a single `main.js` + `manifest.json` pair, but the scaffold gives it the build, the checks and the release commands for free.

## How listing works

1. A pull request adds `{ id, name, author, description, repo, tags }` to `registry/community-plugins.json`.
2. The registry bot downloads the repo's latest release and checks it the way the app does. It comments with the assets, a checksum, the owner, the license and the permissions, and labels the pull request **registry: ready** or **registry: needs changes**.
3. A maintainer reads the plugin's source and merges.

Plugins run in a sandbox and can only use the permissions the user approved at install. Listing isn't an endorsement, so read a plugin's permissions before you approve it.

## About this repo

Noteral's main repository generates everything here except the registry file, using `scripts/export-plugin-hub.mjs`. Send pull requests for docs, the SDK or the CLI here too, and they get carried back. The tests run with `node --test registry/*.test.mjs`.

MIT licensed.

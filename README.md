# LedFx Helper on Discord

A small Cloudflare Worker (`ledfx-discord`) that answers with links to the right places:

| Command | What it does |
| --- | --- |
| `/bug` and `/fr` | Tell how to report a bug or suggest something, with the links |
| `/guide` | Finds a page of [LedFx's guide](https://docs.ledfx.app) while you type, and posts the link |
| Right-click a message > Apps > **Ask for a bug report** | Asks the person who wrote it to report it on GitHub, or to press **Post it for me** |

It has no rights on the server and stores nothing. It can't read the channels: Discord sends it the command, and for **Ask for a bug report** the one message that it was used on.

## Post it for me

For somebody without a GitHub account. Only the person who was asked can press the button:

1. A form asks what happened, and says that the answers become public.
2. A preview shows what everybody will be able to read. Nothing is posted before they press **Make it public**.
3. The helper makes the issue, without a name, and posts its link in the channel. Under it, the same person can **Take it down**.

A private channel of the team gets each report with its text, who wrote it and where, so that the team can ask them, and can act when somebody uses this to harass others. The form says that the team keeps a copy. If somebody wants that one deleted too, an admin decides.

**Take it down** puts the label `take down` on the issue. The workflow `take-down-report.yml` of LedFx/LedFx then moves it to the private repository LedFx/taken-down. It can't come back from there: GitHub moves no issue from a private repository to a public one. The team can take down a report of the helper with the same label.

It needs two secrets, under **Settings > Variables and Secrets** of the Worker in Cloudflare's dashboard. Without both, the button doesn't show.

| Secret | What it is |
| --- | --- |
| `GITHUB_KEY` | A private key of LedFx's GitHub App `ledfx-helper`, of its own: the whole `.pem` file. The helper makes itself a token for issues in LedFx/LedFx alone |
| `LOG_WEBHOOK` | The address of a webhook in the private channel |

## Change a text

Edit `worker.js` and open a pull request: `ANSWERS` has the texts of `/bug` and `/fr`, and `PAGES` the pages that `/guide` finds. Once it is merged, Cloudflare tests, builds and deploys `main` by itself (Workers Builds). If something went wrong, put the version before back under **Deployments** of the Worker `ledfx-discord` in Cloudflare's dashboard.

## Test and build

With Node.js 22.19 or newer:

```bash
npm ci
npm test
npm run build
npx cf deploy --prebuilt --dry-run   # checks the build, uploads nothing
```

## Discord

In Discord's Developer Portal, the Worker's address stands under General Information as "Interactions Endpoint URL". The public key in `worker.js` comes from the same page.

Discord keeps its own list of the commands. After a change to a name or a description in `commands.json`, send it the file. That needs the app's token from the page Bot of the Developer Portal, in `DISCORD_TOKEN`:

```bash
curl -X PUT https://discord.com/api/v10/applications/1587361435921678461/commands \
  -H "Authorization: Bot $DISCORD_TOKEN" -H "Content-Type: application/json" -d @commands.json
```

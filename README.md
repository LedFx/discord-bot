# LedFx Helper on Discord

A small Cloudflare Worker (`ledfx-discord`) that answers with links to the right places:

| Command | What it does |
| --- | --- |
| `/bug` and `/fr` | Tell how to report a bug or suggest something, with the links |
| `/guide` | Finds a page of [LedFx's guide](https://docs.ledfx.app) while you type, and posts the link |
| Right-click a message > Apps > **Ask for a bug report** | Asks the person who wrote it to report it on GitHub, or to press **Post it for me** |

It has no rights on the server and stores nothing. It can't read the channels: Discord sends it the command, and for **Ask for a bug report** the one message that it was used on.

## Post it for me

For somebody without a GitHub account. Only the person who was asked can press the button. A form asks what happened and says that everybody can read the answers. Then the helper makes the issue, without a name, and posts its link in the channel.

In a private channel of the team it writes who reported which issue, and where. That is the only place that connects the two: delete the line there if somebody asks for it.

It needs two secrets, under **Settings > Variables and Secrets** of the Worker in Cloudflare's dashboard. Without both, the button doesn't show.

| Secret | What it is |
| --- | --- |
| `GITHUB_KEY` | A private key of the GitHub App "LedFx Helper": the whole `.pem` file. The app may write issues in LedFx/LedFx, and nothing else. Its id is in `github.js` |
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

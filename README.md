# /bug and /fr on LedFx's Discord

A small Cloudflare Worker (`ledfx-discord`). When somebody types `/bug` or `/fr`, it answers in the channel with a short text and two buttons that lead to the right places. It has no rights on the server, holds no secret and stores nothing.

## Change a text

Edit `ANSWERS` in `worker.js` and open a pull request. Merging it deploys it.

The two buttons link to `bug_report.md` and `feature_request.md` in [LedFx/LedFx's `.github/ISSUE_TEMPLATE`](https://github.com/LedFx/LedFx/tree/main/.github/ISSUE_TEMPLATE). When one of those files is renamed or becomes a form, change its link in `worker.js` on the same day.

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

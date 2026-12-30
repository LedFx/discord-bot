// "Post it for me": reports a bug on GitHub for somebody without an account there.
//
// The person who was asked fills in a form, sees what will be public, and only then makes it
// public. Later they can take it down. Nothing is stored here: the preview carries the text,
// and the buttons carry who may press them.
//
// Two secrets are kept in Cloudflare. Without them the button doesn't show.
//   GITHUB_KEY   see github.js
//   LOG_WEBHOOK  the webhook of the team's private channel, which gets who posted what

import { change, message, REPORT, replyToYou } from "./discord.js";
import { makeIssue, takeDown } from "./github.js";

export const canPost = (env) => Boolean(env?.GITHUB_KEY && env?.LOG_WEBHOOK);

const button = (style, label, ...id) => ({ type: 2, style, label, custom_id: id.join(":") });
const [BLUE, GRAY, RED] = [1, 2, 4];

const WARNING = [
  "⚠️ **This becomes public on GitHub.** Everybody can read it, and people who follow LedFx get it by email.",
  "Your name isn't added. Leave out names, passwords, keys and addresses.",
  "LedFx's team sees who posted what, and keeps a copy, also if you take it down later.",
].join("\n");

const FIELDS = [
  { id: "title", label: "The bug in one line", description: "Such as: The lights stop after a scene change", style: 1, max_length: 100 },
  { id: "steps", label: "What did you do?", description: "Step by step, so that somebody else can do the same." },
  { id: "happened", label: "What happened, and what did you expect?" },
  {
    id: "system",
    label: "Your LedFx, computer and lights",
    description: "Such as: LedFx 3.0.0, Windows 11, WLED with 300 LEDs",
    style: 1,
    max_length: 200,
    required: false,
  },
];

const form = (place, said = {}) =>
  Response.json({
    type: 9,
    data: {
      custom_id: `form:${place}`,
      title: "Post a bug on GitHub, in public",
      components: [
        { type: 10, content: WARNING },
        ...FIELDS.map(({ id, label, description, ...more }) => ({
          type: 18,
          label,
          description,
          component: { type: 4, custom_id: id, style: 2, max_length: 1500, value: said[id] || undefined, ...more },
        })),
      ],
    },
  });

// The preview shows each answer in a box of its own, and they are read from there again.
const boxes = (said) =>
  FIELDS.filter(({ id }) => said[id]).map(({ id, label }) =>
    id === "title" ? { title: said.title } : { title: label, description: said[id] },
  );
const inBoxes = (embeds) =>
  Object.fromEntries([
    ["title", embeds[0].title],
    ...embeds.slice(1).map(({ title, description }) => [FIELDS.find(({ label }) => label === title).id, description]),
  ]);

const preview = (said, place, text) => [
  text,
  [button(RED, "Make it public", "send", place), button(GRAY, "Change it", "change", place), button(GRAY, "Don't post", "stop")],
  { embeds: boxes(said) },
];
const LOOK = "**This is what everybody will be able to read.** Nothing is posted yet. Is it all right?";

export function submitted(call) {
  const [what, place] = call.data.custom_id.split(":");
  if (what !== "form") return undefined;
  const said = Object.fromEntries(
    call.data.components.filter((c) => c.component).map(({ component }) => [component.custom_id, component.value.trim() || (component.custom_id === "system" ? "" : "-")]),
  );
  // After "Change it", the new preview takes the place of the old one.
  const again = call.message?.flags & 64;
  return (again ? change : replyToYou)(...preview(said, place, LOOK));
}

export function pressed(call, env, context) {
  const [what, ...rest] = call.data.custom_id.split(":");
  const { user } = call.member;
  const later = (work, text) => {
    // GitHub can take longer than the 3 seconds that Discord waits.
    context.waitUntil(work);
    return change(text);
  };
  switch (what) {
    case "post": {
      const [person, place] = rest;
      if (user.id === person) return form(place);
      return replyToYou("Only the person who was asked can use this button. To report a bug of your own, type /bug.", REPORT);
    }
    case "change":
      return form(rest[0], inBoxes(call.message.embeds));
    case "stop":
      return change("Nothing was posted.");
    case "send":
      return later(post(call, env, rest[0]), "One moment, it's on its way to GitHub...");
    case "down": {
      const [person, issue] = rest;
      if (user.id !== person) {
        return replyToYou("Only the person who reported this can take it down. If something is wrong with it, please tell a moderator.");
      }
      return replyToYou(
        `Take #${issue} off GitHub? It can't be made public again.`,
        [button(RED, "Take it down", "gone", issue), button(GRAY, "Leave it", "stay")],
      );
    }
    case "stay":
      return change("It stays on GitHub.");
    case "gone":
      return later(remove(call, env, rest[0]), "One moment...");
  }
}

const send = async (url, method, body) => {
  const answer = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!answer.ok) throw new Error(`Discord answered ${answer.status}`);
};
const hook = (call) => `https://discord.com/api/v10/webhooks/${call.application_id}/${call.token}`;
const rewrite = (call, ...of) => send(`${hook(call)}/messages/@original`, "PATCH", { embeds: [], ...message(...of) });

async function post(call, env, place) {
  const said = inBoxes(call.message.embeds);
  const { user } = call.member;
  let issue;
  try {
    issue = await makeIssue(env, said);
  } catch {
    await rewrite(call, ...preview(said, place, "**That didn't work, and nothing was posted.** Please try again later."));
    return;
  }
  const { number, html_url: url } = issue;
  const wrote = `https://discord.com/channels/${call.guild_id}/${call.channel_id}/${place}`;
  await Promise.allSettled([
    send(env.LOG_WEBHOOK, "POST", message(`**#${number}** is from <@${user.id}> (${user.username}): <${url}>\nThey wrote about it here: ${wrote}`, [], { embeds: boxes(said) })),
    send(
      hook(call),
      "POST",
      message(
        `Thank you, <@${user.id}>! It's on GitHub now, without your name: ${url}\nIf the team has a question, somebody asks you here.`,
        [button(GRAY, "Take it down", "down", user.id, number)],
      ),
    ),
    rewrite(call, `It's public now: ${url}\nIf something in it is wrong, press **Take it down** under the message in the channel.`),
  ]);
}

async function remove(call, env, issue) {
  const { user } = call.member;
  try {
    await takeDown(env, issue);
  } catch {
    await rewrite(call, "That didn't work. Maybe it is gone already. If not, please tell a moderator.");
    return;
  }
  await Promise.allSettled([
    send(
      env.LOG_WEBHOOK,
      "POST",
      message(
        `**#${issue}** was taken down by <@${user.id}> (${user.username}). It moves to https://github.com/LedFx/taken-down/issues\nStill public after a few minutes? Then use **Transfer issue** on https://github.com/LedFx/LedFx/issues/${issue}`,
      ),
    ),
    rewrite(
      call,
      `#${issue} goes off GitHub in the next minutes. LedFx's team keeps a copy that isn't public.\nSome people may have got it by email already. If a password or key was in it, please change it now.`,
    ),
  ]);
}

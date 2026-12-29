// LedFx on Discord: answers /bug and /fr with the right links.
// Runs as a Cloudflare Worker. Discord calls it when somebody types a command.
// It holds no secret, stores nothing, and sees nothing but the command itself.

// The app's public key, from Discord's Developer Portal. Not a secret.
const PUBLIC_KEY = "9fe96f89d8c925633b7aee693bb77068ec8636a7ea2cb043987056ef52cdf780";

const NEW_ISSUE = "https://github.com/LedFx/LedFx/issues/new?template=";
const link = (label, url) => ({ type: 2, style: 5, label, url });

const ANSWERS = {
  bug: {
    text: [
      "**Found a bug?** Please report it on GitHub, so that it doesn't get lost and you hear when it's fixed.",
      "",
      "This helps us most:",
      "- What you did, what happened, and what you expected",
      "- Your version of LedFx, your system and your lights",
      "- The log. Look through it first: everybody can read it, so no passwords or keys",
      "",
      "You need a free GitHub account. Not sure whether it's a bug? Ask in <#1142300474146570421>.",
    ],
    buttons: [
      link("Report a bug", NEW_ISSUE + "bug_report.md"),
      link("How to get the log", "https://docs.ledfx.app/en/latest/howto/report.html"),
    ],
  },
  fr: {
    text: [
      "**Have an idea for LedFx?** Please suggest it on GitHub, so that it doesn't get lost.",
      "",
      "Tell us what you'd like to do and why. Somebody may have asked for the same: then a 👍 there helps more than a new one.",
      "",
      "You need a free GitHub account.",
    ],
    buttons: [
      link("Suggest something", NEW_ISSUE + "feature_request.md"),
      link("See what others asked for", "https://github.com/LedFx/LedFx/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement"),
    ],
  },
};

const bytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

// Discord signs each call, and checks that we refuse wrong signatures.
async function isFromDiscord(request, body, publicKey) {
  const signature = request.headers.get("X-Signature-Ed25519") ?? "";
  const timestamp = request.headers.get("X-Signature-Timestamp") ?? "";
  if (!/^[0-9a-f]{128}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", bytes(publicKey), "Ed25519", false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, bytes(signature), new TextEncoder().encode(timestamp + body));
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("LedFx's Discord commands: /bug and /fr");
    const body = await request.text();
    if (!(await isFromDiscord(request, body, env?.PUBLIC_KEY ?? PUBLIC_KEY))) {
      return new Response("Wrong signature", { status: 401 });
    }
    const call = JSON.parse(body);
    if (call.type === 1) return Response.json({ type: 1 }); // Discord asks whether we are there
    const name = call.data?.name;
    const answer = Object.hasOwn(ANSWERS, name) ? ANSWERS[name] : undefined;
    if (call.type !== 2 || !answer) return new Response("Unknown command", { status: 400 });
    return Response.json({
      type: 4, // answer in the channel, for everybody
      data: {
        content: answer.text.join("\n"),
        flags: 4, // no link previews
        allowed_mentions: { parse: [] },
        components: [{ type: 1, components: answer.buttons }],
      },
    });
  },
};

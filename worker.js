// LedFx Helper on Discord: answers the commands of commands.json with the right links.
// Runs as a Cloudflare Worker. Discord calls it when somebody uses a command.
// It holds no secret and stores nothing. It sees the command, and the message that
// "Ask for a bug report" is used on: of that, it takes who wrote it and where it is.

// The app's public key, from Discord's Developer Portal. Not a secret.
const PUBLIC_KEY = "9fe96f89d8c925633b7aee693bb77068ec8636a7ea2cb043987056ef52cdf780";

const link = (label, url) => ({ type: 2, style: 5, label, url });

const GUIDE = "https://docs.ledfx.app/en/latest/";
const REPORT = [
  link("Report a bug", "https://github.com/LedFx/LedFx/issues/new/choose"),
  link("How to get the log", GUIDE + "howto/report.html"),
];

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
    buttons: REPORT,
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
      link("Suggest something", "https://github.com/LedFx/LedFx/issues/new/choose"),
      link("See what others asked for", "https://github.com/LedFx/LedFx/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement"),
    ],
  },
};

// What /guide finds: a page, its title, and more words that people may type.
const PAGES = [
  ["installing", "Installation and Setup", "install download windows mac linux docker raspberry pi"],
  ["guide/first_steps", "First steps", "start begin beginner new"],
  ["guide/add_a_light", "Add a light", "device wled led strip esp32"],
  ["guide/where_is_your_music", "Where is your music?", "audio sound input microphone loopback no reaction"],
  ["troubleshoot/trouble", "When something doesn't work", "help problem broken crash folder"],
  ["troubleshoot/network", "Lights that stutter or lag", "network wifi slow delay flicker wled"],
  ["howto/report", "Report a problem", "bug log issue"],
  ["guide/effects", "Effects and colors", "gradient brightness"],
  ["settings/scenes", "Scenes", "save look"],
  ["settings/playlists", "Playlists", "scenes change"],
  ["guide/spotify", "Scenes at a moment in a song", "spotify trigger"],
  ["settings/now_playing", "What plays", "now playing song title cover album art"],
  ["guide/home_assistant", "Home Assistant", "hass mqtt smart home automation"],
  ["settings/sendspin", "Sendspin and Music Assistant", "audio stream"],
  ["settings/snapcast", "Snapcast", "audio stream multiroom"],
  ["settings/directing_audio", "Sound and silence", "audio volume quiet"],
  ["settings/general", "Settings and backup", "export import config"],
  ["guide/lights_off", "Lights off", "turn off blackout"],
  ["guide/play_live", "Play live", "dj party"],
  ["guide/color_pads", "Color pads", "launchpad midi"],
  ["guide/page_of_ledfx_2", "The page of LedFx 2", "old frontend interface"],
  ["howto/virtuals", "One light of several devices", "virtual combine segments group"],
  ["howto/mapping", "Where the LEDs are", "matrix layout map"],
  ["howto/tips", "How many LEDs can a controller take?", "wled esp32 esp8266 fps limit"],
  ["howto/wled_sound_effects", "Let WLED's own sound effects follow LedFx", "audio sync reactive"],
  ["howto/soundswitch_dmx", "Lighting desk (DMX, SoundSwitch, QLC+)", "sacn e131 artnet"],
  ["howto/dummy_matrix", "Try LedFx without lights", "demo dummy test"],
  ["howto/https", "LedFx over HTTPS", "ssl certificate browser"],
  ["devices/finding_devices", "Finding devices", "scan discover search wled"],
  ["devices/hue", "Philips Hue", "bridge light"],
  ["devices/lifx", "LIFX", "light bulb"],
  ["devices/nanoleaf", "Nanoleaf", "light panels"],
  ["devices/govee", "Govee", "light"],
  ["devices/twinkly", "Twinkly", "light"],
  ["devices/openrgb", "OpenRGB", "pc keyboard razer"],
  ["devices/artnet", "Art-Net", "dmx"],
  ["devices/ddp", "DDP", "wled protocol"],
  ["launch", "Command Line Options", "start arguments port"],
  ["api_v2", "API v2 reference", "rest developer"],
  ["privacy", "Privacy", "crash reports data"],
];

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// The pages that have every word. Those that have them in their title come first.
function find(text) {
  const words = plain(text).split(" ");
  const has = (place) => words.every((word) => place.includes(word));
  const titled = PAGES.filter(([, title]) => has(plain(title)));
  return [...titled, ...PAGES.filter((page) => !titled.includes(page) && has(plain(page.join(" "))))];
}

const reply = (text, buttons, more = {}) =>
  Response.json({
    type: 4, // answer in the channel, for everybody
    data: {
      content: text,
      flags: 4, // no link previews
      allowed_mentions: { parse: [] },
      components: [{ type: 1, components: buttons }],
      ...more,
    },
  });
const ONLY_FOR_YOU = { flags: 4 | 64 };

function guide(typed) {
  const page = PAGES.find(([path]) => path === typed) ?? find(typed)[0];
  if (!page) {
    return reply("I found no page for that. This is the whole guide, with a search:", [link("Open the guide", GUIDE)], ONLY_FOR_YOU);
  }
  const [path, title] = page;
  return reply(`**${title}**, in LedFx's guide:`, [link("Open the page", `${GUIDE}${path}.html`)]);
}

function ask(call) {
  const message = call.data.resolved?.messages?.[call.data.target_id];
  if (!message || message.author.bot) {
    return reply("An app wrote that message, so there is nobody to ask.", REPORT, ONLY_FOR_YOU);
  }
  const place = `https://discord.com/channels/${call.guild_id}/${call.channel_id}/${message.id}`;
  const text = [
    `<@${message.author.id}>, [what you wrote](${place}) sounds like a bug in LedFx. Thank you for telling us!`,
    "",
    "Could you report it on GitHub? There it doesn't get lost, and you hear when it's fixed. You need a free account. If you don't want one, say so here, and somebody will add it for you.",
  ];
  return reply(text.join("\n"), REPORT, { allowed_mentions: { users: [message.author.id] } });
}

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
    if (request.method !== "POST") return new Response("LedFx Helper, for LedFx's Discord");
    const body = await request.text();
    if (!(await isFromDiscord(request, body, env?.PUBLIC_KEY ?? PUBLIC_KEY))) {
      return new Response("Wrong signature", { status: 401 });
    }
    const call = JSON.parse(body);
    if (call.type === 1) return Response.json({ type: 1 }); // Discord asks whether we are there
    const name = call.data?.name;
    const typed = String(call.data?.options?.[0]?.value ?? "");
    if (call.type === 4 && name === "guide") {
      // While somebody types. Discord takes 25 at most.
      const choices = find(typed).slice(0, 25).map(([path, title]) => ({ name: title, value: path }));
      return Response.json({ type: 8, data: { choices } });
    }
    if (call.type === 2 && name === "guide") return guide(typed);
    if (call.type === 2 && name === "Ask for a bug report") return ask(call);
    if (call.type === 2 && Object.hasOwn(ANSWERS, name)) {
      return reply(ANSWERS[name].text.join("\n"), ANSWERS[name].buttons);
    }
    return new Response("Unknown command", { status: 400 });
  },
};

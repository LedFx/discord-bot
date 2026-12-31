// What the helper's answers are made of.

export const link = (label, url) => ({ type: 2, style: 5, label, url });

export const GUIDE = "https://docs.ledfx.app/en/latest/";
export const REPORT = [
  link("Report a bug", "https://github.com/LedFx/LedFx/issues/new/choose"),
  link("How to get the report file", GUIDE + "howto/report.html#one-file-with-everything"),
];

export const message = (content, buttons = [], more = {}) => ({
  content,
  // 4: no link previews. It would hide boxes of our own too.
  flags: more.embeds?.length ? 0 : 4,
  allowed_mentions: { parse: [] },
  components: buttons.length ? [{ type: 1, components: buttons }] : [],
  ...more,
});

// Answers in the channel, for everybody or only for the person who asked.
export const reply = (...of) => Response.json({ type: 4, data: message(...of) });
export function replyToYou(...of) {
  const data = message(...of);
  return Response.json({ type: 4, data: { ...data, flags: data.flags | 64 } });
}
// Changes the message whose button was pressed. Who sees it stays as it is.
export const change = (...of) => Response.json({ type: 7, data: { embeds: [], ...message(...of) } });

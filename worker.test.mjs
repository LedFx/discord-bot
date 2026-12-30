import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("./worker.js", import.meta.url), "utf8");
const { default: worker } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const { publicKey, privateKey } = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const env = { PUBLIC_KEY: Buffer.from(await crypto.subtle.exportKey("raw", publicKey)).toString("hex") };
const call = async (payload, { tamper = false, unsigned = false } = {}) => {
  const body = JSON.stringify(payload), time = "1";
  const s = Buffer.from(await crypto.subtle.sign("Ed25519", privateKey, Buffer.from(time + body))).toString("hex");
  const headers = unsigned ? {} : { "X-Signature-Ed25519": s, "X-Signature-Timestamp": time };
  return worker.fetch(new Request("https://x/", { method: "POST", body: tamper ? body + " " : body, headers }), env);
};
test("answers Discord's check", async () => assert.deepEqual(await (await call({ type: 1 })).json(), { type: 1 }));
test("refuses wrong and missing signatures", async () => {
  assert.equal((await call({ type: 1 }, { tamper: true })).status, 401);
  assert.equal((await call({ type: 1 }, { unsigned: true })).status, 401);
});
for (const [name, form] of [["bug", "issues/new/choose"], ["fr", "issues/new/choose"]])
  test("/" + name + " leads to its form", async () => {
    const { type, data } = await (await call({ type: 2, data: { name } })).json();
    assert.equal(type, 4);
    assert.ok(data.content.length < 2000);
    assert.ok(data.components[0].components[0].url.endsWith("LedFx/LedFx/" + form));
    for (const b of data.components[0].components) assert.ok(b.url.length <= 512 && b.label.length <= 80);
    assert.deepEqual(data.allowed_mentions, { parse: [] });
  });
test("refuses other commands", async () => assert.equal((await call({ type: 2, data: { name: "toString" } })).status, 400));
test("a browser gets a plain answer", async () => assert.equal((await worker.fetch(new Request("https://x/"), env)).status, 200));
test("answers every command that Discord knows", async () => {
  const data = { target_id: "5", resolved: { messages: { 5: { id: "5", author: { id: "7" } } } }, options: [{ value: "wled" }] };
  for (const { name } of JSON.parse(readFileSync(new URL("./commands.json", import.meta.url), "utf8")))
    assert.equal((await call({ type: 2, data: { ...data, name } })).status, 200, name);
});
const typing = async (value) =>
  (await (await call({ type: 4, data: { name: "guide", options: [{ value, focused: true }] } })).json()).data.choices;
const open = async (value) => (await (await call({ type: 2, data: { name: "guide", options: [{ value }] } })).json()).data;
test("/guide offers pages while somebody types", async () => {
  assert.equal((await typing("")).length, 25);
  assert.equal((await typing("Hue"))[0].value, "devices/hue");
  assert.equal((await typing("home assist"))[0].value, "guide/home_assistant");
  assert.ok((await typing("Docker")).some(({ value }) => value === "installing"));
  assert.deepEqual(await typing("xyzzy"), []);
  for (const { name } of await typing("")) assert.ok(name.length <= 100);
});
test("/guide opens the page, also when nothing was picked", async () => {
  for (const value of ["devices/hue", "philips"])
    assert.ok((await open(value)).components[0].components[0].url.endsWith("/en/latest/devices/hue.html"));
  const nothing = await open("xyzzy @everyone");
  assert.equal(nothing.flags, 68);
  assert.ok(!nothing.content.includes("xyzzy"));
});
const asked = async (author) =>
  (await (await call({ type: 2, guild_id: "1", channel_id: "2", data: { name: "Ask for a bug report", target_id: "5",
    resolved: { messages: { 5: { id: "5", content: "secret words", author } } } } })).json()).data;
test("asks the writer of a message, and nobody else", async () => {
  const data = await asked({ id: "7" });
  assert.ok(data.content.includes("<@7>") && data.content.includes("/channels/1/2/5"));
  assert.ok(!data.content.includes("secret words"));
  assert.deepEqual(data.allowed_mentions, { users: ["7"] });
});
test("doesn't ask an app", async () => assert.equal((await asked({ id: "7", bot: true })).flags, 68));

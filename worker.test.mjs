import assert from "node:assert/strict";
import test from "node:test";
import { createPrivateKey } from "node:crypto";
import { readFileSync } from "node:fs";
import worker from "./worker.js";
const { publicKey, privateKey } = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const env = { PUBLIC_KEY: Buffer.from(await crypto.subtle.exportKey("raw", publicKey)).toString("hex") };
const call = async (payload, { tamper = false, unsigned = false, more = {}, context } = {}) => {
  const body = JSON.stringify(payload), time = "1";
  const s = Buffer.from(await crypto.subtle.sign("Ed25519", privateKey, Buffer.from(time + body))).toString("hex");
  const headers = unsigned ? {} : { "X-Signature-Ed25519": s, "X-Signature-Timestamp": time };
  return worker.fetch(new Request("https://x/", { method: "POST", body: tamper ? body + " " : body, headers }), { ...env, ...more }, context);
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

const rsa = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
// As GitHub gives it: PKCS #1.
const pem = createPrivateKey({ key: Buffer.from(await crypto.subtle.exportKey("pkcs8", rsa.privateKey)), format: "der", type: "pkcs8" })
  .export({ type: "pkcs1", format: "pem" });
const more = { GITHUB_KEY: pem, GITHUB_APP_ID: "42", LOG_WEBHOOK: "https://log/" };
const at = { guild_id: "1", channel_id: "2", application_id: "3", token: "tok" };
test("offers to post only when it can", async () => {
  const data = { name: "Ask for a bug report", target_id: "5", resolved: { messages: { 5: { id: "5", author: { id: "7" } } } } };
  const buttons = async (options) => (await (await call({ type: 2, ...at, data }, options)).json()).data.components[0].components;
  assert.equal((await buttons({})).length, 2);
  assert.equal((await buttons({ more }))[2].custom_id, "post:7:5");
});
test("opens the form for the person who was asked, and nobody else", async () => {
  const press = async (id) =>
    (await call({ type: 3, ...at, member: { user: { id } }, data: { custom_id: "post:7:5" } }, { more })).json();
  assert.equal((await press("8")).data.flags, 68);
  const { type, data } = await press("7");
  assert.equal(type, 9);
  assert.equal(data.custom_id, "form:5");
  assert.ok(data.title.length <= 45 && data.components.length <= 5);
  for (const { label = "", description = "" } of data.components) assert.ok(label.length <= 45 && description.length <= 100);
});
const submit = async (t, status) => {
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, { method, headers, body }) => {
    sent.push({ url, method, headers, body: body && JSON.parse(body) });
    if (!url.startsWith("https://api.github.com")) return new Response("{}");
    return Response.json({ id: 9, token: "short", number: 12, html_url: "https://github.com/LedFx/LedFx/issues/12" }, { status });
  });
  const fields = { title: "Lights stop", steps: "Asked @someone", happened: "Dark", system: "" };
  const components = [{ type: 10 }, ...Object.entries(fields).map(([custom_id, value]) => ({ type: 18, component: { type: 4, custom_id, value } }))];
  const waiting = [];
  const answer = await call({ type: 5, ...at, member: { user: { id: "7", username: "somebody" } }, data: { custom_id: "form:5", components } },
    { more, context: { waitUntil: (work) => waiting.push(work) } });
  assert.deepEqual(await answer.json(), { type: 6 });
  await Promise.all(waiting);
  return sent;
};
test("makes the issue without a name, and tells the team who it was", async (t) => {
  const sent = await submit(t, 200);
  const [head, claims, signature] = sent[0].headers.Authorization.slice(7).split(".");
  const signed = [rsa.publicKey, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${claims}`)];
  assert.ok(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", ...signed));
  assert.equal(JSON.parse(Buffer.from(claims, "base64url")).iss, "42");
  assert.deepEqual(sent[1].body.permissions, { issues: "write" });
  const issue = JSON.stringify(sent[2].body);
  assert.ok(sent[2].url.endsWith("/repos/LedFx/LedFx/issues") && issue.includes("Lights stop"));
  assert.ok(!/somebody"|<@7>|@someone|discord\.com/.test(issue));
  const log = sent.find(({ url }) => url === "https://log/").body;
  for (const part of ["#12", "<@7>", "somebody", "/channels/1/2/5"]) assert.ok(log.content.includes(part), part);
  assert.deepEqual(log.allowed_mentions, { parse: [] });
  assert.equal(sent.find(({ method }) => method === "PATCH").body.components[0].components.length, 2);
});
test("gives the text back when GitHub doesn't take it", async (t) => {
  const sent = await submit(t, 500);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].body.flags, 64);
  assert.ok(sent[1].body.content.includes("Lights stop"));
});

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
for (const [name, form] of [["bug", "issues/new/choose"], ["fr", "issues/new?template=feature_request.md"]])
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

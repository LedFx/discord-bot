// Makes an issue in LedFx/LedFx for somebody without a GitHub account, as LedFx's GitHub App
// "LedFx Helper". env.GITHUB_KEY is a private key of the app. The app may do more, so the
// token made here is for issues in that repository alone.

const API = "https://api.github.com";
// The app's id, from its page on GitHub. Not a secret.
const APP_ID = "6411405";

const base64url = (data) =>
  btoa(String.fromCharCode(...data)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const text = (value) => new TextEncoder().encode(value);

// GitHub gives its keys as PKCS #1, and WebCrypto reads PKCS #8: the same key in an envelope.
function envelope(key) {
  const part = (tag, data) => {
    const size = data.length;
    const length = size < 128 ? [size] : size < 256 ? [0x81, size] : [0x82, size >> 8, size & 255];
    return [tag, ...length, ...data];
  };
  const rsa = [0x30, 13, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 13, 1, 1, 1, 5, 0];
  return new Uint8Array(part(0x30, [2, 1, 0, ...rsa, ...part(4, key)]));
}

async function appToken(env) {
  const key = Uint8Array.from(atob(env.GITHUB_KEY.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const pkcs8 = env.GITHUB_KEY.includes("BEGIN RSA") ? envelope(key) : key;
  const how = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const signer = await crypto.subtle.importKey("pkcs8", pkcs8, how, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const claims = { iat: now - 60, exp: now + 300, iss: env.GITHUB_APP_ID ?? APP_ID };
  const body = [{ alg: "RS256", typ: "JWT" }, claims].map((part) => base64url(text(JSON.stringify(part)))).join(".");
  return `${body}.${base64url(new Uint8Array(await crypto.subtle.sign(how.name, signer, text(body))))}`;
}

async function github(path, token, body) {
  const answer = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ledfx-helper",
    },
    body: body && JSON.stringify(body),
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
  return answer.json();
}

// An @ would tell a stranger on GitHub who has that name.
const harmless = (value) => value.replaceAll("@", "@\u200b");

async function issues(env, path, body) {
  const app = await appToken(env);
  const { id } = await github("/repos/LedFx/LedFx/installation", app);
  const only = { repositories: ["LedFx"], permissions: { issues: "write" } };
  const { token } = await github(`/app/installations/${id}/access_tokens`, app, only);
  return github(`/repos/LedFx/LedFx/issues${path}`, token, body);
}

export function makeIssue(env, { title, steps, happened, system }) {
  const body = [
    "### What did you do?",
    steps,
    "### What happened, and what did you expect?",
    happened,
    "### Version of LedFx, computer and lights",
    system || "_No answer_",
    "---",
    "LedFx Helper posted this for somebody on LedFx's Discord who has no GitHub account. LedFx's team can ask them there.",
  ];
  return issues(env, "", { title: harmless(title), body: harmless(body.join("\n\n")) });
}

// The label starts a workflow of LedFx/LedFx, which moves the issue to a private repository.
// To move it from here, the app would need the right to change LedFx's code.
export const takeDown = (env, issue) => issues(env, `/${issue}/labels`, { labels: ["take down"] });

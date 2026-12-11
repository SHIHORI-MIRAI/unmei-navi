import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { lineInviteCode, lineTrialLink } from "../src/lib/seminar-line-invites.ts";

import { readTrialInviteFragment } from "../src/lib/trial-invite-fragment.ts";

const here = import.meta.url;
const bindings = new Map([
  ["@/lib/trial-access", new URL("../src/lib/trial-access.ts", here).href],
  ["@/lib/seminar-line-invites", new URL("../src/lib/seminar-line-invites.ts", here).href],
  // Use ordinary Node Request/Response for the webhook, whose adapter only needs json().
  ["next/server", "data:text/javascript,export const NextRequest=Request;export const NextResponse=Response;"],
]);
const hooks = registerHooks({ resolve(id, context, next) {
  const url = bindings.get(id);
  return url ? { url, shortCircuit: true } : next(id, context);
} });
const { POST } = await import("../src/app/api/trial/line-invite/route.ts");
hooks.deregister();

const key = "ab".repeat(32);
const secret = "de".repeat(32);
const user = "U" + "12".repeat(16);
const other = "U" + "34".repeat(16);
const fakeOrigin = "https://trial.example.test";
const campaign = "year-end-2026";
const opts = {
  UNMEI_TRIAL_ONLY: "1",
  UNMEI_TRIAL_ORIGIN: fakeOrigin,
  UNMEI_TRIAL_DB_URL: "https://db.example.test",
  UNMEI_TRIAL_DB_SERVER_KEY: "mock-db",
  UNMEI_LINE_CHANNEL_ACCESS_TOKEN: "mock-line",
  UNMEI_LINE_INVITE_MODE: "test",
  UNMEI_LINE_TEST_USER_ID: user,
  UNMEI_LINE_INVITE_WEBHOOK_SECRET: secret,
  UNMEI_LINE_INVITE_KEY: key,
  UNMEI_LINE_INVITE_CAMPAIGN: campaign,
  UNMEI_LINE_INVITE_REDEEM_BEFORE: "2099-01-01T00:00:00Z",
};

function req(fields, json = false) {
  return new Request(fakeOrigin + "/api/trial/line-invite", {
    method: "POST",
    body: json ? JSON.stringify(fields) : new URLSearchParams(fields),
    ...(json ? { headers: { "Content-Type": "application/json" } } : {}),
  });
}

test("different LINE people receive different links; re-entry belongs to the same code", () => {
  const code = lineInviteCode(key, campaign, "live", user);
  assert.equal(code, lineInviteCode(key, campaign, "live", user));
  assert.notEqual(code, lineInviteCode(key, campaign, "live", other));
  assert.notEqual(code, lineInviteCode(key, campaign, "test", user));
  const url = new URL(lineTrialLink(fakeOrigin, code));
  assert.equal(url.pathname, "/trial");
  assert.equal(url.search, "");
  assert.equal(url.hash, "#invite=" + code);
  assert.equal(readTrialInviteFragment(url.hash), code);
  assert.equal(readTrialInviteFragment("#invite=" + code + "&invite=" + code), null);
  assert.equal(readTrialInviteFragment("#invite=invalid"), null);
});

test("UTAGE webhook registers an unstarted code before sending one private LINE reply", async (t) => {
  const old = Object.fromEntries(Object.keys(opts).map((k) => [k, process.env[k]]));
  Object.assign(process.env, opts);
  t.after(() => { for (const [k, v] of Object.entries(old)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }});
  const calls = [];
  let dbAccepts = true, lineAccepts = true;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    if (String(url).startsWith(opts.UNMEI_TRIAL_DB_URL)) return Response.json(dbAccepts);
    return new Response(null, { status: lineAccepts ? 200 : 500 });
  });
  assert.equal((await POST(req({ secret: "00".repeat(32), line_user_id: user }))).status, 403);
  assert.equal((await POST(req({ secret, line_user_id: other }))).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await POST(req({ secret, line_user_id: user }))).status, 200);
  assert.equal((await POST(req({ secret, line_user_id: user }, true))).status, 200);
  assert.match(calls[0].url, /unmei_register_seminar_line_invite$/);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["p_hash", "p_redeem_before"]);
  assert.equal(calls[1].body.to, user);
  assert.match(calls[1].body.messages[0].text, /#invite=[a-f0-9]{20}/);
  assert.deepEqual(calls[0].body, calls[2].body);
  assert.equal(calls[1].body.messages[0].text, calls[3].body.messages[0].text);
  dbAccepts = false;
  assert.equal((await POST(req({ secret, line_user_id: user }))).status, 503);
  assert.equal(calls.length, 5, "no LINE message for a failed registration");
  dbAccepts = true;
  lineAccepts = false;
  assert.equal((await POST(req({ secret, line_user_id: user }))).status, 502);
  process.env.UNMEI_LINE_INVITE_REDEEM_BEFORE = "2000-01-01T00:00:00Z";
  assert.equal((await POST(req({ secret, line_user_id: user }))).status, 410);
  process.env.UNMEI_TRIAL_ONLY = "0";
  assert.equal((await POST(req({ secret, line_user_id: user }))).status, 404);
});

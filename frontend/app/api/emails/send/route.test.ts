import assert from "node:assert/strict";
import test from "node:test";

const origin = "https://ornder.com";
const userName = "Example User";
const token = "fictional_token-123";

function request(type: string, props: Record<string, unknown>) {
  return new Request(`${origin}/api/emails/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer fictional-test-secret",
    },
    body: JSON.stringify({ type, to: "recipient@example.com", props: { userName, ...props } }),
  });
}

test("email action links are validated before delivery", async (t) => {
  const config = {
    NODE_ENV: "production",
    EMAIL_SERVICE_SECRET: "fictional-test-secret",
    RESEND_API_KEY: "re_fictional",
    RESEND_FROM_EMAIL: "no-reply@example.com",
    FRONTEND_URL: `${origin}/`,
  };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, config);
  const { POST } = await import("./route");

  const deliveries: {html: string; subject: string}[] = [];
  let fail = false;
  const send = t.mock.method(globalThis, "fetch", (_url: unknown, init?: RequestInit) => {
    deliveries.push(JSON.parse(String(init?.body)));
    return fail ? Response.json({message:"internal-provider-canary"}, {status: 500}) : Response.json({ id: "mock-message" });
  });
  const validVerification = request("verify-email", { verifyUrl: `${origin}/verify-email?token=${token}` });

  await t.test("rejects malformed or non-origin configuration", async () => {
    for (const frontendUrl of [
      `${origin},http://localhost:3000`,
      `${origin} http://localhost:3000`,
      `${origin}/http://localhost:3000`,
      `${origin}/home`,
      `${origin}?`,
      `${origin}#`,
      "http://localhost:3000",
      "https://localhost:3000",
    ]) {
      process.env.FRONTEND_URL = frontendUrl;
      assert.equal((await POST(validVerification.clone())).status, 503, frontendUrl);
    }
    process.env.FRONTEND_URL = config.FRONTEND_URL;
    assert.equal(send.mock.callCount(), 0);
  });

  await t.test("rejects invalid verification and reset links", async () => {
    for (const [type, prop] of [["verify-email", "verifyUrl"], ["password-reset", "resetUrl"]]) {
      const path = `/${type === "verify-email" ? "verify-email" : "reset-password"}`;
      for (const url of [
        `${origin}/http://localhost:3000${path}?token=${token}`,
        `${origin}/%68ttp%3A%2F%2Flocalhost:3000${path}?token=${token}`,
        `https://other.example${path}?token=${token}`,
        `https://ornder.com@other.example${path}?token=${token}`,
        `${origin}//other.example${path}?token=${token}`,
        `${origin}/home/..${path}?token=${token}`,
        `${origin}/home?token=${token}`,
        `${origin}${path}`,
        `${origin}${path}?token=`,
        `${origin}${path}?TOKEN=${token}`,
        `${origin}${path}?token=${token}&token=duplicate`,
        `${origin}${path}?token=${token}&next=https://other.example`,
        `${origin}${path}?token=${token}#fragment`,
      ]) {
        assert.equal((await POST(request(type, { [prop]: url }))).status, 400, url);
      }
    }
    assert.equal(send.mock.callCount(), 0);
  });

  await t.test("rejects incorrect login destinations and malformed digest URLs", async () => {
    assert.equal((await POST(request("login-alert", {
      ipAddress: "192.0.2.42",
      securityUrl: `${origin}/settings/security?next=https://other.example`,
    }))).status, 400);
    assert.equal((await POST(request("digest", {
      appUrl: origin,
      notifications: [{ title: "Activity", body: "A new reply", link: `${origin}/http://localhost:3000` }],
    }))).status, 400);
    assert.equal(send.mock.callCount(), 0);
  });

  await t.test("accepts links matching the existing templates", async () => {
    const requests = [
      validVerification,
      request("password-reset", { resetUrl: `${origin}/reset-password?token=${token}` }),
      request("welcome", { appUrl: `${origin}/home` }),
      request("login-alert", { ipAddress: "192.0.2.42", securityUrl: `${origin}/settings/security/` }),
      request("digest", {
        appUrl: origin,
        notifications: [{ title: "Activity", body: "A new reply", link: `${origin}/post/123?view=thread#reply` }],
      }),
      request("moderation-action", { appUrl: origin, action: "A post was removed." }),
    ];
    for (const input of requests) {
      const response = await POST(input);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, id: "mock-message" });
    }
    assert.equal(send.mock.callCount(), requests.length);
    const links = ["/verify-email?token=", "/reset-password?token=", "/home", "/settings/security", "/post/123", ""];
    deliveries.forEach(({html, subject}, index) => {
      assert.ok(subject);
      assert.match(html, /OrnderLogo.png/);
      assert.match(html, /Ornder/);
      assert.ok(html.includes(origin + links[index]));
      assert.doesNotMatch(html, /fictional-test-secret|re_fictional/);
    });
  });

  await t.test("escapes untrusted text and rejects unsafe digest links", async () => {
    const markup = "<b>Fixture & text</b>";
    for (const link of ["javascript:alert(1)", "//other.example/path", "https://other.example/path"]) {
      const input = request("digest", { appUrl: origin, notifications: [{title: markup, body: markup, link}] });
      assert.equal((await POST(input)).status, 400);
    }
    assert.equal(deliveries.length, 6);
    const input = request("digest", {
      userName: markup, appUrl: origin,
      notifications: [{title: markup, body: markup, link: origin + "/home"}],
    });
    assert.equal((await POST(input)).status, 200);
    const { html } = deliveries[6];
    assert.doesNotMatch(html, /<b>Fixture/);
    assert.match(html, /&lt;b&gt;Fixture &amp; text&lt;\/b&gt;/);
  });

  await t.test("rejects missing authorization and hides provider errors", async () => {
    const input = request("welcome", { appUrl: origin });
    input.headers.delete("authorization");
    assert.equal((await POST(input)).status, 401);
    assert.equal(deliveries.length, 7);
    fail = true;
    const response = await POST(request("welcome", { appUrl: origin }));
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /internal-provider-canary|fictional/);
  });
});

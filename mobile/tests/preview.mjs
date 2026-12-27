// Run against a local Expo development server with no API configured.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const child = spawn("python", ["-B", "-u", "tests/backend.py", "--browser"], {
  stdio: ["pipe", "pipe", "inherit"],
});
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
const password = "Ax9!" + randomBytes(15).toString("hex");
child.stdin.write(password + "\n");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console error");
  });
  page.on("pageerror", (e) => {
    errors.push(e.name);
    console.log(e.name, e.message.slice(0, 100));
  });
  await page.route("https://**", (route) => route.abort());
  let queue = Promise.resolve();
  await page.route("**/*.bundle?*", async (route) => {
    const response = await route.fetch({ timeout: 360000 });
    const code = await response.text();
    const body = code.replace(
      /apiRoot\((?:process|_expoVirtualEnv)\.env\.EXPO_PUBLIC_API_URL\)/g,
      'apiRoot("https://preview.invalid/api/")',
    );
    console.log("Dev bundle", response.status(), body !== code);
    if (body === code) return route.abort();
    await route.fulfill({ response, body });
  });
  await page.route("https://preview.invalid/**", (route) => {
    queue = queue.then(async () => {
      const req = route.request(),
        url = new URL(req.url());
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "authorization,content-type",
        "content-type": "application/json",
      };
      if (req.method() === "OPTIONS")
        return route.fulfill({ headers, status: 204 });
      child.stdin.write(
        JSON.stringify({
          method: req.method(),
          path: url.pathname + url.search,
          data: req.postData() || "",
          auth: req.headers().authorization || "",
        }) + "\n",
      );
      const [status, body] = JSON.parse((await lines.next()).value);
      console.log(req.method(), url.pathname, status);
      await route.fulfill({ status, headers, body });
    });
    return queue;
  });
  const ready = async () => {
    while (true) {
      const { done, value } = await lines.next();
      if (done) break;
      if (value === "READY") return;
    }
    throw Error("Bridge failed");
  };
  await ready();
  await page.goto("http://localhost:8091", { timeout: 360000 });
  const label = (s) => page.getByLabel(s, { exact: true }).first();
  const click = (s) => page.getByText(s, { exact: true }).first().click();
  const sizes = async () => {
    for (const width of [320, 360, 375, 390, 414]) {
      await page.setViewportSize({ width, height: 750 });
      await page.waitForTimeout(160);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  };
  await page.getByPlaceholder("you@example.com").waitFor({ timeout: 90000 });
  await sizes();
  for (const theme of ["dark", "light", "system"]) await click(theme);
  await page.getByPlaceholder("you@example.com").fill("tester@example.invalid");
  await page.getByPlaceholder("Password", { exact: true }).fill(password);
  await click("Sign in");
  await label("Love").waitFor();
  await sizes();
  await click("Refresh");
  await page.waitForTimeout(700);
  for (const action of ["Love", "Me Too", "Save", "Unsave"]) {
    await label(action).click();
    await page.waitForTimeout(400);
  }
  await click("@river");
  await click("Stand With");
  await page
    .getByText(/Standing with/)
    .first()
    .waitFor();
  await page.goBack();
  await label("You stand with this person").waitFor();
  await click("Latest");
  await page.getByText("Anonymous", { exact: true }).first().waitFor();
  await page
    .getByText(/Isolated feed entry/)
    .first()
    .click();
  await page.getByText("No comments yet.").waitFor();
  await label("Write a comment").fill("An isolated comment");
  await click("Send comment");
  await click("Reply");
  await label("Write a reply").fill("An isolated reply");
  await click("Send reply");
  await page.getByText("An isolated reply", { exact: true }).waitFor();
  await click("Back to comments");
  await page.getByText("View replies (1)").waitFor();
  await page.goBack();
  await label("Create a post").click();
  await label("What's on your mind?").fill("An isolated publication");
  await label("Category").click();
  await click("Education");
  await label("Post").click();
  await label("Account menu").click();
  await click("My posts");
  await page.waitForURL("**/my-posts");
  await page
    .getByText("An isolated publication", { exact: true })
    .last()
    .waitFor();
  await page.goBack();
  await label("Account menu").click();
  await queue;
  child.stdin.write(JSON.stringify({ letter: true }) + "\n");
  assert.equal((await lines.next()).value, "delivered");
  await click("Letters");
  await page.getByText("A private note", { exact: true }).waitFor();
  await click("Mark as read");
  await page.getByText("Anonymous letter", { exact: true }).waitFor();
  await page.goBack();
  await label("Account menu").click();
  await click("Sign out");
  await page.getByPlaceholder("you@example.com").waitFor();
  await click("New to Ornder? Sign up");
  for (const [key, value] of Object.entries({
    "Full name": "Other Viewer",
    Username: "secondviewer",
    "you@example.com": "two@example.invalid",
    Password: password,
    "Confirm password": password,
  })) {
    await page.getByPlaceholder(key, { exact: true }).fill(value);
  }
  await click("Sign up");
  await click("Resend verification email");
  await page.getByText(/Resend in/).waitFor();
  assert.equal(await label("Love").count(), 0);
  await queue;
  child.stdin.write(JSON.stringify({ verify: true }) + "\n");
  assert.equal((await lines.next()).value, "verified");
  await label("Love").waitFor({ timeout: 45000 });
  assert.equal(await page.getByLabel("You stand with this person").count(), 0);
  assert.deepEqual(errors, []);
  assert(
    await page.evaluate(
      () => !Object.values(localStorage).some((value) => value.includes("eyJ")),
    ),
  );
  console.log("PASS browser flow");
} finally {
  child.kill();
  await browser.close();
}

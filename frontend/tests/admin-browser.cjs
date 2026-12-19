/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require(process.env.DSE_PLAYWRIGHT_PATH ||
  "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const origin = "http://127.0.0.1:3107";
const out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw Error("Set DSE_SCREENSHOT_DIR");
fs.mkdirSync(out, { recursive: true });
const id = "22222222-2222-4222-8222-222222222222";
const actor = "11111111-1111-4111-8111-111111111111";
const now = new Date().toISOString();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fixture(browser, { width = 1440, theme = "light", mode = "admin", failOverview = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await context.addInitScript(theme => {
    localStorage.setItem("dse.theme", theme);
    localStorage.setItem("dse.accessToken", "synthetic-admin");
    localStorage.setItem("dse.refreshToken", "synthetic-refresh");
  }, theme);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  let enabled = true;
  let capital = 100000;
  let checks = 0;
  let fail = failOverview;
  let releaseOverview;
  const overviewGate = new Promise(resolve => { releaseOverview = resolve; });
  let account = { id, name: "Synthetic Trader", email: "trader@example.invalid", role: "user",
    accountStatus: "active", suspended: false, timeoutUntil: null, commentsRestricted: false,
    commentsRestrictedAt: null, createdAt: now, lastSignInAt: null, cashBalance: "100000.00" };
  const other = { ...account, id: actor, name: "Synthetic Administrator", role: "admin" };
  const event = { id: "2", occurredAt: now, actorId: actor, targetId: id, reason: "Synthetic review",
    action: "ban", requestId: actor };
  const calls = [];
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    const method = route.request().method();
    const params = Object.fromEntries(url.searchParams);
    const name = url.pathname.replace("/api", "");
    const body = route.request().postDataJSON() || null;
    calls.push({ name, method, params, body });
    const json = (value, status = 200) => route.fulfill({ status, json: value });
    const settings = () => ({ startingCapital: enabled ? capital : null, configurable: enabled });
    if (name === "/auth/me") {
      checks++;
      if (mode === "blocked") return json({message: "Restricted"}, 403);
      return json({ id: actor, name: other.name, email: other.email, avatarUrl: null,
        role: mode === "user" ? "user" : "admin", aal: mode === "mfa" ? "aal1" : "aal2" });
    }
    if (name === "/alerts/unread") return json({ count: 0 });
    if (mode !== "admin") return json({ message: "Denied" }, 403);
    if (name === "/admin/overview") {
      await delay(200);
      if (fail) { await overviewGate; fail = false; return json({ message: "Internal SQL detail" }, 503); }
      return json({ ...settings(), users: 24, active: 20, banned: 2, timedOut: 2,
        commentRestricted: 6, lastSync: now, recentActivity: [event] });
    }
    if (name === "/admin/users") {
      if (params.cursor) return json({ items: [other], nextCursor: null });
      const matches = (!params.status || account.accountStatus === params.status) &&
        (!params.q || account.name.toLowerCase().includes(params.q.toLowerCase()));
      return json({ items: matches ? [account] : [], nextCursor: matches && !params.status ? "users-cursor" : null });
    }
    if (name === "/admin/users/" + id) return json(account);
    if (name === "/admin/users/" + id + "/moderation") {
      await delay(300);
      if (body.action === "timeout") {
        assert.ok(Date.parse(body.expiresAt) > Date.now());
        account = { ...account, accountStatus: "timedOut", timeoutUntil: body.expiresAt };
      }
      if (body.action === "ban") account = { ...account, accountStatus: "banned", timeoutUntil: null };
      if (["unban","remove_timeout","restore_account"].includes(body.action))
        account = { ...account, accountStatus: "active", timeoutUntil: null };
      if (body.action === "restrict_comments") account = { ...account, commentsRestricted: true, commentsRestrictedAt: now };
      if (body.action === "restore_comments") account = { ...account, commentsRestricted: false, commentsRestrictedAt: null };
      return json(account);
    }
    if (name === "/admin/settings") {
      if (method === "PUT") capital = body.startingCapital;
      return json(settings());
    }
    if (name === "/admin/audit") return json(params.cursor
      ? { items: [{ ...event, id: "1", reason: "Older review" }], nextCursor: null }
      : { items: [event], nextCursor: "2" });
    return json({ message: "Unexpected fixture route" }, 404);
  });
  return { page, context, calls, errors, releaseOverview, disable: () => { enabled = false; }, checks: () => checks };
}

async function visit(f) { await f.page.goto(origin + "/admin"); }
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = (page, name) => page.screenshot({ path: path.join(out, name + ".png"), fullPage: true });

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath:
    "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe" });
  try {
    for (const [mode, prompt] of [["user", "Administrator access is unavailable"], ["blocked", "Administrator access is unavailable"], ["mfa", "Verify your authenticator"]]) {
      const f = await fixture(browser, { mode });
      await visit(f);
      await f.page.getByText(prompt, { exact: false }).waitFor();
      assert.equal(f.calls.some(call => call.name.startsWith("/admin/")), false);
      await button(f.page, "Account menu").click();
      await f.page.waitForFunction(() => !!document.querySelector('[aria-label="Account menu"][aria-expanded="true"]'));
      assert.equal(await f.page.locator('a[href="/admin"]').count(), 0);
      await f.context.close();
    }
    const f = await fixture(browser, { failOverview: true });
    const { page } = f;
    await visit(f);
    await page.getByRole("main").getByText("Loading...", { exact: true }).waitFor();
    f.releaseOverview();
    await page.getByText("The server could not complete this request.", { exact: false }).waitFor();
    assert.equal(await page.getByText("Internal SQL detail").count(), 0);
    await button(page, "Retry").click();
    await page.getByText("Registered users").waitFor();
    assert.equal(await page.getByRole("link", { name: "Market data sync" }).getAttribute("href"), "/admin/sync");
    await button(page, "Account menu").click();
    await page.getByRole("link", { name: "Admin dashboard", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await shot(page, "01-overview-light");
    await button(page, "Users").click();
    await page.getByRole("button", { name: "Details for Synthetic Trader" }).waitFor();
    await page.getByLabel("Search users").fill("Synthetic");
    assert.equal(f.calls.filter(call => call.params.q).length, 0);
    await button(page, "Search").click();
    await page.getByRole("button", { name: "Details for Synthetic Trader" }).waitFor();
    assert.ok(f.calls.some(call => call.params.q === "Synthetic"));
    await page.getByLabel("Account status").selectOption("banned");
    await page.getByText("No accounts match these filters.").waitFor();
    await page.getByLabel("Account status").selectOption("");
    await page.getByRole("button", { name: "Details for Synthetic Trader" }).waitFor();
    await button(page, "Next").click();
    await page.getByRole("button", { name: "Details for Synthetic Administrator" }).waitFor();
    await button(page, "Previous").click();
    await page.getByRole("button", { name: "Details for Synthetic Trader" }).waitFor();
    await shot(page, "03-user-management");
    await button(page, "Details for Synthetic Trader").click();
    await page.getByRole("dialog", { name: "Synthetic Trader" }).waitFor();
    const actions = [["Ban account", "ban"], ["Remove ban", "unban"], ["Apply timeout", "timeout"],
      ["End timeout", "remove_timeout"], ["Ban account", "ban"], ["Restore account access", "restore_account"],
      ["Restrict comments", "restrict_comments"], ["Restore comments", "restore_comments"]];
    for (const [label, action] of actions) {
      await button(page, label).click();
      const dialog = page.getByRole("dialog", { name: label });
      await dialog.waitFor();
      await dialog.getByLabel("Moderation reason").fill("   ");
      await button(dialog, "Confirm action").click();
      await dialog.getByText("Enter a moderation reason.").waitFor();
      await dialog.getByLabel("Moderation reason").fill("Synthetic review");
      if (action === "timeout") {
        assert.equal(await dialog.getByLabel("Timeout duration").locator("option").count(), 8);
        await dialog.getByLabel("Timeout duration").selectOption("custom");
        await dialog.getByLabel("Expiration in your local time").fill("2000-01-01T00:00");
        await button(dialog, "Confirm action").click();
        await dialog.getByText("Choose an expiration in the future.").waitFor();
        await dialog.getByLabel("Timeout duration").selectOption("60");
        await shot(page, "04-moderation-dialog");
      }
      const before = f.calls.filter(call => call.body?.action).length;
      await button(dialog, "Confirm action").dblclick();
      await page.getByRole("dialog", { name: "Synthetic Trader" }).waitFor();
      await page.getByRole("dialog").getByText("trader@example.invalid").waitFor();
      const after = f.calls.filter(call => call.body?.action);
      assert.equal(after.length, before + 1);
      assert.equal(after.at(-1).body.action, action);
      assert.ok(f.calls.filter(call => call.name === "/admin/users/" + id).length > before + 1);
    }
    await button(page, "Close").click();
    await button(page, "Starting capital").click();
    const amount = page.getByLabel("New amount (BDT)");
    await amount.fill("999.999");
    await button(page, "Review change").click();
    await page.getByText("Enter BDT 1,000 to 100,000,000", { exact: false }).waitFor();
    await amount.fill("200000.25");
    await button(page, "Review change").click();
    await button(page, "Save starting capital").click();
    await page.getByText("Starting capital updated.").waitFor();
    await page.getByLabel("New amount (BDT)").waitFor();
    assert.ok(f.calls.some(call => call.method === "PUT" && call.body.startingCapital === 200000.25));
    await shot(page, "05-starting-capital");
    await button(page, "Audit history").click();
    await page.getByText("Synthetic review", { exact: true }).waitFor();
    await shot(page, "06-audit-history");
    await button(page, "Next").click();
    await page.getByText("Older review").waitFor();
    f.disable();
    await button(page, "Starting capital").click();
    await page.getByText("Starting capital configuration is disabled.").waitFor();
    assert.equal(await page.getByLabel("New amount (BDT)").count(), 0);
    assert.deepEqual(f.errors, []);
    await f.context.close();

    for (const width of [320, 375, 768, 1440]) {
      const responsive = await fixture(browser, { width, theme: "dark" });
      await visit(responsive);
      await responsive.page.getByText("Registered users").waitFor();
      assert.equal(await responsive.page.locator("html").getAttribute("data-theme"), "dark");
      assert.equal(await responsive.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (width === 1440) await shot(responsive.page, "02-overview-dark");
      if (width === 375) await shot(responsive.page, "07-mobile-admin");
      await button(responsive.page, "Users").click();
      await button(responsive.page, "Details for Synthetic Trader").click();
      await responsive.page.getByRole("dialog", { name: "Synthetic Trader" }).waitFor();
      assert.equal(await responsive.page.evaluate(() => {
        const box = document.querySelector("dialog").getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      }), true);
      assert.deepEqual(responsive.errors, []);
      await responsive.context.close();
    }
    console.log("PASS: admin access, loading/error recovery, search, filtering, paging, details, seven actions, settings, audit, navigation, and four responsive widths");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

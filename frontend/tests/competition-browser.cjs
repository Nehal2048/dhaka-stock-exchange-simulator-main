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
const id = "11111111-1111-4111-8111-111111111111";
const timestamp = delta => new Date(Date.now() + delta).toISOString();
const upcoming = { id, name: "Synthetic DSE Cup", rules: "Use your existing virtual wallet. Recognition only.",
  status: "upcoming", starts_at: timestamp(86400000), ends_at: timestamp(172800000),
  started_at: null, finished_at: null, cancelled_at: null };
const active = { ...upcoming, status: "active", starts_at: timestamp(-172800000),
  started_at: timestamp(-170000000), ends_at: timestamp(-1000) };
const completed = { ...active, status: "completed", finished_at: timestamp(-500) };

async function fixture(browser, { admin = false, aal = "aal2", width = 1440, theme = "light", initial = upcoming, once = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await context.addInitScript(theme => {
    localStorage.setItem("dse.theme", theme);
    localStorage.setItem("dse.accessToken", "synthetic-competition");
    localStorage.setItem("dse.refreshToken", "synthetic-refresh");
  }, theme);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  let item = { ...initial };
  let joined = false;
  const calls = [];
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    const rest = url.pathname.slice(4);
    const method = route.request().method();
    calls.push([rest, method, route.request().postDataJSON()]);
    const json = (data, status = 200) => route.fulfill({ status, json: data });
    if (rest === "/auth/me") return json({ id, name: "Synthetic Account", role: admin ? "admin" : "user", aal });
    if (rest === "/alerts/unread") return json({ count: 0 });
    if (rest === "/admin/overview") return json({ users: 2, active: 2, banned: 0, timedOut: 0,
      commentRestricted: 0, startingCapital: 100000, configurable: true, lastSync: null, recentActivity: [] });
    if (rest.startsWith("/admin/") && (!admin || aal !== "aal2")) return json({}, 403);
    const api = rest.replace(/^\/admin/, "");
    if (api === "/competitions" && method === "GET") {
      if (once) { once = false; return json({ message: "internal" }, 503); }
      const filter = url.searchParams.get("status");
      return json({ items: filter && filter !== item.status ? [] : [item], nextOffset: null });
    }
    if (api === "/competitions" && method === "POST") return json({ id });
    if (api === "/competitions/" + id && method === "GET") return json({
      competition: item, joined, eligible: !admin, registrationOpen: item.status === "upcoming",
      participants: admin ? [{ id, name:"Synthetic Trader", eligible:true, baseline:"100000.00", baselineAt:now() }] : null,
      audit: admin ? [{ id:1, action:"create", occurred_at:now(), actor_id:id, reason:null }] : null,
      valuedAt: item.status === "upcoming" ? null : now(),
      rankings: item.status === "upcoming" ? [] : [{ name:"Synthetic Trader", rank:1, returnPct:"2.25000000", status:"ranked", isMe:!admin }],
    });
    if (api.includes("/join")) joined = true;
    if (api.includes("/leave")) joined = false;
    if (api.includes("/end")) item = completed;
    if (api.includes("/cancel")) item = { ...item, status: "cancelled" };
    return json({ id });
  });
  return { context, page, calls, errors };
}
const now = () => timestamp(0);
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = (page, name) => page.screenshot({ path: path.join(out,name+".png"), fullPage:true });

(async () => {
  const browser = await chromium.launch({ headless:true, executablePath:
    "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe" });
  try {
    for (const [admin, aal, label] of [[false,"aal2","Administrator access is unavailable"],[true,"aal1","Verify your authenticator"]]) {
      const f=await fixture(browser,{ admin,aal });
      await f.page.goto(origin+"/admin");
      await f.page.getByText(label,{exact:false}).waitFor();
      assert.equal(f.calls.some(([name])=>name.startsWith("/admin/competitions")),false);
      await f.context.close();
    }
    const a=await fixture(browser,{admin:true});
    await a.page.goto(origin+"/admin");
    await button(a.page,"Competitions").click();
    await button(a.page,"Open Synthetic DSE Cup").waitFor();
    await shot(a.page,"01-admin-list");
    const status = a.page.getByLabel("Competition status");
    assert.equal(await status.inputValue(),"");
    await status.selectOption("completed");
    await a.page.getByText("No competitions match this filter.").waitFor();
    await button(a.page,"Create competition").click();
    await a.page.getByLabel("Name",{exact:true}).fill("Synthetic DSE Cup");
    await a.page.getByLabel("Rules").fill("Virtual recognition only.");
    await shot(a.page,"02-create-form");
    await a.page.getByLabel("Scheduled start (local time)").fill("2090-01-01T10:00");
    await a.page.getByLabel("Scheduled end (local time)").fill("2090-01-02T10:00");
    await button(a.page,"Save competition").click();
    await a.page.getByText("Competition saved.").waitFor();
    assert.equal(await status.inputValue(),"");
    await button(a.page,"Open Synthetic DSE Cup").waitFor();
    await a.page.getByText("Participants",{exact:true}).waitFor();
    await shot(a.page,"03-participants");
    await button(a.page,"Edit competition").click();
    await a.page.getByLabel("Scheduled start (local time)").fill("2090-01-01T10:00");
    await a.page.getByLabel("Scheduled end (local time)").fill("2090-01-02T10:00");
    await button(a.page,"Save competition").click();
    const editForm = a.page.getByRole("form", { name: "Edit competition" });
    try { await editForm.waitFor({state: "hidden", timeout: 5000}); }
    catch (failure) { throw Error(JSON.stringify({calls: a.calls, errors: a.errors, form: await editForm.innerText(),
      invalid: await editForm.locator("input:invalid").evaluateAll(nodes => nodes.map(node => [node.name,node.validationMessage]))}), { cause: failure }); }
    assert.ok(a.calls.some(([url, method])=>url.endsWith(id) && method==="PATCH"));
    await button(a.page,"Cancel competition").click();
    await a.page.getByLabel("Cancellation reason").fill("Fixture cancellation");
    await button(a.page,"Confirm").click();
    await a.page.getByRole("article",{name:"Competition details"}).getByText("Cancelled",{exact:true}).waitFor();
    assert.deepEqual(a.errors,[]);
    await a.context.close();

    const u=await fixture(browser,{once:true});
    await u.page.goto(origin+"/competitions");
    await u.page.getByRole("alert").waitFor();
    await button(u.page,"Retry").click();
    await button(u.page,"Open Synthetic DSE Cup").waitFor();
    await shot(u.page,"04-user-browsing");
    await u.page.getByLabel("Competition status").selectOption("completed");
    await u.page.getByText("No competitions match this filter.").waitFor();
    await u.page.getByLabel("Competition status").selectOption("");
    await button(u.page,"Open Synthetic DSE Cup").click();
    await button(u.page,"Join competition").click();
    await button(u.page,"Confirm").click();
    await u.page.getByText("You are registered.").waitFor();
    await button(u.page,"Withdraw registration").click();
    await button(u.page,"Confirm").click();
    await u.page.getByText("You are not registered.").waitFor();
    await u.context.close();

    const live=await fixture(browser,{initial:active,theme:"dark"});
    await live.page.goto(origin+"/competitions");
    await button(live.page,"Open Synthetic DSE Cup").click();
    await live.page.getByText("Live rankings",{exact:true}).waitFor();
    assert.equal(await live.page.locator("html").getAttribute("data-theme"),"dark");
    await shot(live.page,"05-active-rankings");
    await live.context.close();

    const final=await fixture(browser,{initial:active,admin:true});
    await final.page.goto(origin+"/admin");
    await button(final.page,"Competitions").click();
    await button(final.page,"Open Synthetic DSE Cup").click();
    await button(final.page,"Finalize results").click();
    await button(final.page,"Confirm").click();
    await final.page.getByText("Frozen final results",{exact:true}).waitFor();
    await final.page.getByText("Winner",{exact:false}).waitFor();
    await shot(final.page,"06-frozen-results");
    await final.context.close();

    for (const width of [320,375,768]) {
      const mobile=await fixture(browser,{initial:completed,width,theme:"dark"});
      await mobile.page.goto(origin+"/competitions");
      await button(mobile.page,"Open Synthetic DSE Cup").click();
      await mobile.page.getByText("Frozen final results",{exact:true}).waitFor();
      assert.equal(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if(width===375) await shot(mobile.page,"07-mobile");
      assert.deepEqual(mobile.errors,[]);
      await mobile.context.close();
    }
    console.log("PASS: competition admin access, forms, participation, error/empty states, live/final results, themes and widths");
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });

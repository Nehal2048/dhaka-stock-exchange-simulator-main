/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { chromium } = require(process.env.DSE_PLAYWRIGHT_PATH ||
  "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package");
const origin = "http://127.0.0.1:3107";
const user = { name: "Synthetic Profile", email: "profile@example.invalid", role: "user", aal: "aal1" };

async function fixture(browser, resolve, { signedIn = true } = {}) {
  const context = await browser.newContext();
  await context.addInitScript((active) => {
    if (active) {
      localStorage.setItem("dse.accessToken", "fixture-old");
      localStorage.setItem("dse.refreshToken", "fixture-refresh");
    }
  }, signedIn);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    if (url.pathname === "/api/auth/me" || url.pathname === "/api/auth/refresh") return resolve(route, url.pathname);
    if (url.pathname === "/api/alerts/unread") return route.fulfill({ json:{count:0} });
    if (url.pathname === "/api/competitions") return route.fulfill({ json:{items:[],nextOffset:null} });
    return route.abort();
  });
  return { context, page };
}
const button = page => page.getByRole("button", { name:"Account menu" });
async function open(page) {
  await button(page).click();
  const id = await button(page).getAttribute("aria-controls");
  return page.locator('[id="' + id + '"]');
}

(async () => {
  const browser = await chromium.launch({ headless:true, executablePath:
    "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe" });
  try {
    let refreshes = 0;
    let identityReads = 0;
    const renewed = await fixture(browser, (route, pathname) => {
      if (pathname === "/api/auth/refresh") {
        refreshes++;
        return route.fulfill({ json:{accessToken:"fixture-renewed",refreshToken:"fixture-refresh-next"} });
      }
      identityReads++;
      return route.request().headers().authorization === "Bearer fixture-renewed" ?
        route.fulfill({json:user}) : route.fulfill({status:401,json:{}});
    });
    await renewed.page.goto(origin + "/competitions");
    let panel = await open(renewed.page);
    await panel.getByText(user.email).waitFor();
    assert.equal(refreshes,1);
    assert.equal(await panel.getByRole("link",{name:"Admin dashboard"}).count(),0);
    const readsAfterOpen = identityReads;
    await button(renewed.page).click();
    panel = await open(renewed.page);
    await panel.getByText(user.email).waitFor();
    assert.equal(identityReads, readsAfterOpen);
    await renewed.context.close();

    for (const [status,message] of [[403,"Account access is restricted."],[503,"Profile is temporarily unavailable."]]) {
      let failing = true;
      const f = await fixture(browser, route => failing ? route.fulfill({status,json:{}}) :
        route.fulfill({json:{...user,role:"admin",aal:"aal2"}}));
      await f.page.goto(origin + "/competitions");
      panel = await open(f.page);
      await panel.getByRole("alert").getByText(message).waitFor();
      assert.equal(await panel.getByText("Loading profile…").count(),0);
      assert.equal(await panel.getByRole("link",{name:"Admin dashboard"}).count(),0);
      if (status === 503) {
        failing = false;
        await panel.getByRole("button",{name:"Retry profile"}).click();
        await panel.getByRole("link",{name:"Admin dashboard"}).waitFor();
        failing = true;
        await button(f.page).click();
        panel = await open(f.page);
        await panel.getByRole("alert").getByText(message).waitFor();
        assert.equal(await panel.getByRole("link",{name:"Admin dashboard"}).count(),0);
      }
      await f.context.close();
    }

    const unauthenticated = await fixture(browser, route => route.fulfill({status:401,json:{}}),{signedIn:false});
    await unauthenticated.page.goto(origin + "/competitions");
    panel = await open(unauthenticated.page);
    await panel.getByRole("link",{name:"Sign in"}).waitFor();
    assert.equal(await panel.getByText("Loading profile…").count(),0);
    await unauthenticated.context.close();

    let finish;
    const paused = new Promise(resolve => {finish=resolve;});
    const timeout = await fixture(browser, async route => {
      await paused;
      await route.fulfill({json:user}).catch(() => {});
    });
    await timeout.page.clock.install();
    await timeout.page.goto(origin + "/competitions");
    const started = timeout.page.waitForRequest(req => req.url().endsWith("/api/auth/me"));
    panel = await open(timeout.page);
    await started;
    await panel.getByText("Loading profile…").waitFor();
    await timeout.page.clock.fastForward(13000);
    await panel.getByRole("alert").getByText("Profile is temporarily unavailable.").waitFor();
    finish();
    assert.equal(await panel.getByText(user.email).count(),0);
    await timeout.context.close();
    console.log("PASS profile refresh, regular versus AAL2 navigation, restricted and retry states, signed-out state, timeout and stale response");
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});

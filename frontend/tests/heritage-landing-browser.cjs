/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.DSE_PLAYWRIGHT_PATH ||
  "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package");
const origin = "http://127.0.0.1:3107";
const out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set DSE_SCREENSHOT_DIR");
fs.mkdirSync(out, { recursive:true });

const principal = { id:"fixture", name:"Synthetic Trader", email:"fixture@example.invalid", role:"user", aal:"aal1" };
const session = { accessToken:"fixture-access", refreshToken:"fixture-refresh" };

async function fixture(browser, options = {}) {
  const context = await browser.newContext({ viewport:{width:options.width ?? 1440,height:950},
    colorScheme:options.theme ?? "light", reducedMotion:"reduce" });
  await context.addInitScript(({ signedIn, theme }) => {
    if (signedIn) {
      localStorage.setItem("dse.accessToken","fixture-access");
      localStorage.setItem("dse.refreshToken","fixture-refresh");
    }
    if (theme && !localStorage.getItem("dse.theme")) localStorage.setItem("dse.theme",theme);
  }, options);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  let loginCount = 0, signupCount = 0, refreshCount = 0;
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    if (url.pathname === "/api/auth/login") { loginCount++; return route.fulfill({json:session}); }
    if (url.pathname === "/api/auth/signup") { signupCount++; return route.fulfill({json:session}); }
    if (url.pathname === "/api/auth/refresh") { refreshCount++; return route.fulfill({json:session}); }
    if (url.pathname === "/api/auth/me") {
      const auth = route.request().headers().authorization;
      if (auth === "Bearer fixture-access") return route.fulfill({json:principal});
      return route.fulfill({status:401,json:{}});
    }
    if (url.pathname === "/api/alerts/unread") return route.fulfill({json:{count:0}});
    return route.fulfill({status:503,json:{message:"Synthetic widget unavailable"}});
  });
  return { context,page,errors,loginCount:()=>loginCount,signupCount:()=>signupCount,refreshCount:()=>refreshCount };
}
function themeGroup(page) { return page.getByRole("radiogroup",{name:"Color theme"}); }
async function snapshot(page,name,fullPage=true) {
  await page.screenshot({path:path.join(out,name+".png"),fullPage,animations:"disabled"});
}

(async () => {
  const browser = await chromium.launch({headless:true,executablePath:
    "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe"});
  try {
    for (const theme of ["light","dark"]) for (const width of [320,375,768,1024,1440]) {
      const f = await fixture(browser,{theme,width});
      await f.page.goto(origin);
      await f.page.getByRole("heading",{level:1,name:/Master the market/}).waitFor();
      assert.equal(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      assert.equal(await f.page.locator("html").getAttribute("data-theme"),theme);
      await f.page.waitForFunction(() => {
        const image = document.querySelector('img[src*="heritage-dhaka"]');
        return image?.complete && image.naturalWidth > 0;
      });
      const chosen = theme === "dark" ? "Night" : "Day";
      assert.equal(await themeGroup(f.page).getByRole("radio",{name:chosen}).getAttribute("aria-checked"),"true");
      if (width === 1440 || width === 375) await snapshot(f.page,"landing-"+chosen.toLowerCase()+"-"+width);
      if (width === 320) {
        await f.page.locator("summary").filter({hasText:"Menu"}).click();
        const nav = f.page.getByRole("navigation",{name:"Mobile landing navigation"});
        await nav.getByRole("link",{name:"How it works"}).click();
        await f.page.waitForURL("**/#how-it-works");
        assert.equal(await nav.isVisible(),false);
      }
      assert.deepEqual(f.errors,[]);
      await f.context.close();
      console.log("PASS public landing "+theme+" "+width);
    }

    const f = await fixture(browser);
    await f.page.goto(origin);
    const day = themeGroup(f.page).getByRole("radio",{name:"Day"});
    await day.focus();
    await day.press("ArrowRight");
    const night = themeGroup(f.page).getByRole("radio",{name:"Night"});
    assert.equal(await night.getAttribute("aria-checked"),"true");
    assert.equal(await f.page.evaluate(()=>document.activeElement.textContent.trim()),"Night");
    await f.page.reload();
    assert.equal(await f.page.locator("html").getAttribute("data-theme"),"dark");
    await night.press("Home");
    assert.equal(await day.getAttribute("aria-checked"),"true");
    await f.page.getByRole("link",{name:"Explore features"}).click();
    await f.page.waitForURL("**/#features");
    await f.page.getByRole("link",{name:"Log in to browse"}).click();
    await f.page.waitForURL("**/login");
    await f.page.getByRole("link",{name:"Forgot password?"}).waitFor();
    await f.page.getByLabel("Email").fill("fixture@example.invalid");
    await f.page.getByLabel("Password",{exact:true}).fill("fixture-password");
    await f.page.getByRole("button",{name:"Log in"}).click();
    await f.page.waitForURL("**/dashboard");
    assert.equal(f.loginCount(),1);
    await f.page.getByRole("button",{name:"Account menu"}).click();
    await f.page.getByText(principal.email,{exact:true}).waitFor();
    assert.equal(await f.page.getByRole("link",{name:"Admin dashboard"}).count(),0);
    await snapshot(f.page,"profile-day",false);
    await themeGroup(f.page).getByRole("radio",{name:"Night"}).click();
    await snapshot(f.page,"profile-night",false);
    await f.page.goto(origin);
    await f.page.waitForURL("**/dashboard");
    assert.equal(await f.page.getByRole("link",{name:"Start simulated trading"}).count(),0);
    assert.equal(await f.page.locator("html").getAttribute("data-theme"),"dark");
    await f.context.close();

    const signup = await fixture(browser);
    await signup.page.goto(origin);
    await signup.page.getByRole("link",{name:"Start simulated trading"}).click();
    await signup.page.waitForURL("**/signup");
    await signup.page.getByLabel("Full name").fill("Fixture Trader");
    await signup.page.getByLabel("Email").fill("fixture@example.invalid");
    await signup.page.getByLabel("Phone").fill("01712345678");
    await signup.page.locator('input[name="password"]').fill("fixture-password");
    await signup.page.getByLabel("Confirm password").fill("fixture-password");
    await signup.page.getByRole("button",{name:"Create account"}).click();
    await signup.page.waitForURL("**/dashboard");
    assert.equal(signup.signupCount(),1);
    await signup.context.close();

    const denied = await fixture(browser);
    await denied.page.goto(origin+"/dashboard");
    await denied.page.waitForURL("**/login");
    await denied.page.goto(origin+"/admin");
    await denied.page.waitForURL("**/login");
    await denied.page.goto(origin+"/login#access_token=fixture-access&refresh_token=fixture-refresh");
    await denied.page.waitForURL("**/dashboard");
    await denied.context.close();

    console.log("PASS theme keyboard/reload, protected dashboard and admin, login, signup, email confirmation and guest-only landing");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });

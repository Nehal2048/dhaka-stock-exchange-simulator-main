/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { chromium } = require(process.env.DSE_PLAYWRIGHT_PATH ||
  "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package");

const origin = "http://127.0.0.1:3107";
const principal = { id:"fixture", name:"Synthetic Trader", email:"fixture@example.invalid", role:"user", aal:"aal1" };
const session = { accessToken:"fixture-access", refreshToken:"fixture-refresh" };
const valid = new Set(["fixture-access","fixture-confirmed"]);
const counters = { refresh:new Set(), logout:0 };

function fixtureReply(pathname, authorization, body) {
  if (pathname === "/api/auth/login") return [200,session];
  if (pathname === "/api/auth/signup") return [201,body?.email === "confirm@example.invalid" ?
    {accessToken:null,refreshToken:null} : session];
  if (pathname === "/api/auth/me") {
    const bearer = authorization?.replace(/^Bearer /,"");
    return valid.has(bearer) ? [200,principal] : [401,{}];
  }
  if (pathname === "/api/auth/refresh") {
    counters.refresh.add(body?.refreshToken);
    return body?.refreshToken === "restorable" ? [200,session] : [401,{}];
  }
  if (pathname === "/api/auth/logout") { counters.logout++; return [201,{message:"Session revoked"}]; }
  if (pathname === "/api/alerts/unread") return [200,{count:0}];
  return [503,{message:"Synthetic widget unavailable"}];
}

async function contextFor(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.route("**/*", route => {
    const req=route.request(), url=new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (url.hostname !== "localhost" || url.port !== "4000" || !url.pathname.startsWith("/api/")) return route.abort();
    const [status,data]=fixtureReply(url.pathname,req.headers().authorization,req.postDataJSON());
    return route.fulfill({status,json:data});
  });
  return {context,page};
}

async function browserLogin(page) {
  await page.getByLabel("Email").fill("fixture@example.invalid");
  await page.getByLabel("Password",{exact:true}).fill("fixture-password");
  await page.getByRole("button",{name:"Log in"}).click();
  await page.waitForURL(origin+"/dashboard");
}

async function signup(page,email) {
  await page.getByLabel("Full name").fill("Synthetic Trader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone").fill("01712345678");
  await page.locator('input[name="password"]').fill("fixture-password");
  await page.getByLabel("Confirm password").fill("fixture-password");
  await page.getByRole("button",{name:"Create account"}).click();
}

(async()=>{
  const api=createServer((req,res)=>{
    const path=new URL(req.url,"http://127.0.0.1").pathname;
    const [status,data]=fixtureReply(path,req.headers.authorization);
    res.writeHead(status,{"Content-Type":"application/json"});
    res.end(JSON.stringify(data));
  });
  await new Promise((resolve,reject)=>{api.once("error",reject);api.listen(3110,"127.0.0.1",resolve);});
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe"});
    const navigation=await contextFor(browser);
    for (const route of ["/login", "/signup"]) {
      await navigation.page.goto(origin + route);
      assert.equal(await navigation.page.title(), route === "/login" ? "Log in · DSE Simulator" : "Sign up · DSE Simulator");
      const home = navigation.page.getByRole("link", {name:"Back to home"});
      assert.equal(await home.getAttribute("href"), "/");
      await home.focus();
      await navigation.page.keyboard.press("Enter");
      await navigation.page.waitForURL(origin + "/");
      await navigation.page.goto(origin + route);
      await navigation.page.getByRole("link", {name:"DSE Simulator", exact:true}).click();
      await navigation.page.waitForURL(origin + "/");
    }
    await navigation.context.close();
    const f=await contextFor(browser);
    const guest = await f.page.goto(origin);
    assert.match(guest.headers()["cache-control"],/no-store/);
    assert.equal(await f.page.title(), "DSE Simulator · Practice virtual trading");
    await f.page.getByRole("heading",{level:1,name:/Master the market/}).waitFor();
    await f.page.locator("header").getByRole("link",{name:"Log in",exact:true}).click();
    await browserLogin(f.page);
    await f.page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
    const cookie=(await f.context.cookies()).find(c=>c.name==="dse.guest-session");
    assert.equal(cookie?.httpOnly,true);
    await f.page.goBack();
    await f.page.waitForURL(origin+"/dashboard");

    for(const guest of ["/","/login","/signup"]){
      const raw=await f.context.request.get(origin+guest,{maxRedirects:0});
      assert.equal(raw.status(),307,guest);
      assert.match(raw.headers()["location"],/\/dashboard$/);
      assert.match(raw.headers()["cache-control"],/no-store/);
      await f.page.goto(origin+guest);
      await f.page.waitForURL(origin+"/dashboard");
    }
    await f.page.goBack();
    await f.page.waitForURL(origin+"/dashboard");
    assert.equal(await f.page.getByRole("heading",{level:1,name:/Master the market|Welcome back|Create your account/}).count(),0);
    await f.page.reload();
    await f.page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor();
    await f.page.goto(origin+"/leaderboard");
    await f.page.getByRole("link",{name:"DSE Simulator home"}).click();
    await f.page.waitForURL(origin+"/dashboard");
    await f.page.getByRole("button",{name:"Account menu"}).click();
    await f.page.getByRole("button",{name:"Log out"}).click();
    await f.page.waitForURL(origin+"/");
    await f.page.getByRole("heading",{level:1,name:/Master the market/}).waitFor();
    assert.equal((await f.context.cookies()).some(c=>c.name==="dse.guest-session" && c.value),false);
    await f.page.goBack();
    await f.page.goto(origin+"/dashboard");
    await f.page.waitForURL(origin+"/login");
    assert.ok(counters.logout>0);
    await f.context.close();

    for(const needsConfirmation of [false,true]){
      const f=await contextFor(browser);
      await f.page.goto(origin+"/signup");
      await signup(f.page,needsConfirmation?"confirm@example.invalid":"fixture@example.invalid");
      if(needsConfirmation){
        await f.page.getByText("Account created. One more step.").waitFor();
        assert.equal((await f.context.cookies()).some(c=>c.name==="dse.guest-session"),false);
        await f.page.goto(origin+"/login#type=signup&access_token=fixture-confirmed&refresh_token=fixture-refresh");
      }
      await f.page.waitForURL(origin+"/dashboard");
      assert.ok((await f.context.cookies()).some(c=>c.name==="dse.guest-session"&&c.httpOnly));
      if(!needsConfirmation){
        await f.page.goto(origin+"/login#type=signup&access_token=fixture-confirmed&refresh_token=fixture-refresh");
        await f.page.waitForURL(origin+"/dashboard");
        await f.page.waitForFunction(()=>localStorage.getItem("dse.accessToken")==="fixture-confirmed");
        await f.page.goto(origin+"/reset-password#type=recovery&access_token=fixture-confirmed&refresh_token=fixture-refresh");
        await f.page.locator('input[name="password"]').waitFor();
      }
      await f.context.close();
    }

    for(const restorable of [true,false]){
      const f=await contextFor(browser);
      await f.page.goto(origin);
      await f.page.evaluate(restore=>{
        localStorage.setItem("dse.accessToken","fixture-expired");
        localStorage.setItem("dse.refreshToken",restore?"restorable":"expired");
      },restorable);
      await f.page.goto(origin+"/signup");
      await f.page.waitForURL(origin+(restorable?"/dashboard":"/login"));
      await f.context.close();
    }
    assert.deepEqual(counters.refresh, new Set(["restorable", "expired"]));
    console.log("PASS guest-only server redirects, login/registration/confirmation, Back and reload, logo, logout, recovery, refresh and expired-session fallback");
  } finally {
    await browser?.close();
    api.close();
    api.closeAllConnections();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

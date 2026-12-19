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

const date = "2026-12-11T09:00:00.000Z";
const alice = { rank: 1, name: "Anika Rahman", returnPct: 12.42, totalPnl: 12420, portfolioValue: 112420, isMe: false };
const sadia = { rank: 1, name: "Sadia Nahar", returnPct: 12.42, totalPnl: 24840, portfolioValue: 224840, isMe: false };
const viewer = { rank: 3, name: "Nabil Saha", returnPct: 0, totalPnl: 0, portfolioValue: 144660, isMe: true };
const negative = { rank: 4, name: "Farah Islam", returnPct: -2.5, totalPnl: -2500, portfolioValue: 97500, isMe: false };
const labels = { returnPct:"Portfolio Return %", totalPnl:"Total Profit / Loss", portfolioValue:"Portfolio Value" };
const ranked = (rows, places) => rows.map((entry, i) => ({ ...entry, rank:places[i] }));

function result(sort, mode = "normal") {
  let entries = sort === "returnPct" ? [alice,sadia,viewer,negative] :
    sort === "totalPnl" ? ranked([sadia,alice,viewer,negative],[1,2,3,4]) :
      ranked([sadia,viewer,alice,negative],[1,2,3,4]);
  let me = entries.find(row => row.isMe);
  if (mode === "outside") {
    entries = [...ranked([sadia,alice,negative],[1,2,3]), ...Array.from({length:47}, (_, i) => ({
      rank:i+4, name:"Synthetic Trader "+(i+4), returnPct:-3-i/100, totalPnl:-3000-i, portfolioValue:97000-i,
      isMe:false,
    }))];
    me = { ...viewer, rank:57, returnPct:-5, totalPnl:-5000, portfolioValue:95000 };
  }
  if (mode === "few") { entries=[alice]; me=null; }
  if (mode === "empty") { entries=[]; me=null; }
  if (mode === "incomplete" && sort !== "portfolioValue") return {
    sortedBy:sort, status:"unavailable", dataQuality:"realizedPnlTruncated", entries:[], me:null, meStatus:"unranked", updatedAt:date,
  };
  if (mode === "incomplete") {
    entries = entries.map(row => row.isMe ? { ...row, returnPct:null, totalPnl:null } : row);
    me = entries.find(row => row.isMe);
  }
  return { sortedBy:sort, status:"ready", dataQuality:mode === "incomplete" ? "realizedPnlTruncated" : "complete",
    entries, me, meStatus:me ? "ranked" : "ineligible", updatedAt:date };
}

async function fixture(browser, { width=1440, theme="light", mode="normal" } = {}) {
  const context = await browser.newContext({ viewport:{width,height:900}, reducedMotion:"reduce" });
  await context.addInitScript(({theme}) => {
    localStorage.setItem("dse.theme",theme);
    localStorage.setItem("dse.accessToken","fixture-token");
    localStorage.setItem("dse.refreshToken","fixture-refresh");
  },{theme});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const calls=[], errors=[];
  let respond = sort => ({ json:result(sort,mode) });
  let refreshStatus = 200;
  let refreshes = 0;
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return url.origin === origin ? route.continue() : route.abort();
    const json = (data,status=200) => route.fulfill({status,json:data});
    if (url.pathname === "/api/alerts/unread") return json({count:0});
    if (url.pathname === "/api/auth/me") return json({name:"Fixture User",role:"user",aal:"aal1"});
    if (url.pathname === "/api/auth/refresh") {
      refreshes++;
      return json({accessToken:"fixture-renewed",refreshToken:"fixture-new-refresh"},refreshStatus);
    }
    if (url.pathname !== "/api/leaderboard") return route.abort();
    assert.equal(route.request().method(),"GET");
    assert.equal(url.searchParams.get("limit"),"50");
    const sort=url.searchParams.get("sort");
    const auth=route.request().headers().authorization;
    calls.push({sort,auth});
    const response=await respond(sort,auth);
    await json(response.json,response.status).catch(error => {
      // Category changes abort the obsolete request while the fixture is waiting.
      if (!/already handled|target closed|interception|route\.fulfill/i.test(error.message)) throw error;
    });
  });
  return {context,page,calls,errors, respond:callback => {respond=callback;},
    refreshStatus:status => {refreshStatus=status;}, refreshes:() => refreshes};
}
const button = (page,name) => page.getByRole("button",{name,exact:true});
const rankings = page => page.getByRole("table",{name:"Rankings"});
const personal = page => page.getByRole("region",{name:"Your global rank"});
const shot = (page,name) => page.screenshot({path:path.join(out,name+".png"),animations:"disabled", fullPage:name==="07-mobile"});
async function select(page, sort) {
  await button(page,labels[sort]).click();
  assert.equal(await button(page,labels[sort]).getAttribute("aria-pressed"),"true");
}
async function resized(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
}

(async () => {
  const browser = await chromium.launch({headless:true,executablePath:
    "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe"});
  try {
    const f=await fixture(browser);
    let release;
    const hold=new Promise(resolve => {release=resolve;});
    f.respond(async sort => {await hold; return {json:result(sort)};});
    await f.page.goto(origin+"/leaderboard");
    await f.page.getByText("Loading rankings…").waitFor();
    release();
    await rankings(f.page).waitFor();
    assert.equal(await f.page.getByRole("link",{name:"Leaderboard",exact:true}).getAttribute("aria-current"),"page");
    assert.equal(await f.page.getByRole("link",{name:"Competitions",exact:true}).count(),1);
    await f.page.getByRole("article",{name:"First place"}).getByText("First place · Shared").waitFor();
    assert.equal(await f.page.getByRole("article",{name:"Second place"}).count(),0);
    await rankings(f.page).getByText("+12.42%",{exact:true}).filter({visible:true}).first().waitFor();
    await rankings(f.page).getByText("-2.50%",{exact:true}).filter({visible:true}).first().waitFor();
    await rankings(f.page).getByText("0.00%",{exact:true}).filter({visible:true}).first().waitFor();
    await personal(f.page).getByText("#3",{exact:true}).waitFor();
    await resized(f.page);
    await shot(f.page,"01-return-percentage");

    await select(f.page,"totalPnl");
    await f.page.getByRole("article",{name:"First place"}).getByText("Sadia Nahar").waitFor();
    await f.page.getByRole("article",{name:"Second place"}).getByText("Anika Rahman").waitFor();
    await shot(f.page,"02-total-profit-loss");
    await select(f.page,"portfolioValue");
    await personal(f.page).getByText("#2",{exact:true}).waitFor();
    await shot(f.page,"03-portfolio-value");

    let releaseStale;
    const stale = new Promise(resolve => {releaseStale=resolve;});
    f.respond(async sort => {
      if (sort === "returnPct") {
        await stale;
        return {json:{...result(sort),entries:[{...alice,name:"Obsolete response"}]}};
      }
      return {json:result(sort)};
    });
    const old = f.page.waitForRequest(req => req.url().includes("sort=returnPct"));
    await select(f.page,"returnPct");
    await old;
    await select(f.page,"totalPnl");
    await rankings(f.page).waitFor();
    releaseStale();
    assert.equal(await f.page.getByText("Obsolete response").count(),0);

    let unblockRefresh;
    const refreshHold=new Promise(resolve => {unblockRefresh=resolve;});
    f.respond(async sort => { await refreshHold; return {json:result(sort)}; });
    const refresh=button(f.page,"Refresh rankings");
    const pendingRefresh = f.page.waitForRequest(req => req.url().includes("sort=totalPnl"));
    await refresh.click();
    await pendingRefresh;
    await f.page.getByText("Refreshing rankings…").waitFor();
    assert.equal(await refresh.isDisabled(),true);
    unblockRefresh();
    await f.page.getByText("Refreshing rankings…").waitFor({state:"hidden"});

    f.respond(() => ({status:503,json:{message:"Private error details"}}));
    await refresh.click();
    await f.page.getByRole("alert").getByText("Refresh failed. Showing the previous calculation.").waitFor();
    await rankings(f.page).waitFor();
    assert.equal(await f.page.getByText("Private error details").count(),0);
    f.respond(() => ({status:403,json:{message:"Account access is restricted"}}));
    await refresh.click();
    await f.page.getByRole("alert").getByText("Your account cannot access the leaderboard.").waitFor();
    assert.equal(await rankings(f.page).count(),0);
    assert.equal(await personal(f.page).count(),0);
    assert.deepEqual(f.errors,[]);
    await f.context.close();
    console.log("PASS leaderboard categories, tied podium, stale response, manual single-flight, failed refresh, restricted access");

    const outside=await fixture(browser,{mode:"outside"});
    await outside.page.goto(origin+"/leaderboard");
    await personal(outside.page).getByText("#57",{exact:true}).waitFor();
    await personal(outside.page).getByText("Outside the displayed entries").waitFor();
    assert.equal(await rankings(outside.page).locator("tbody tr").count(),50);
    assert.equal(await rankings(outside.page).getByText("#57",{exact:true}).count(),0);
    await shot(outside.page,"04-personal-rank-outside-top");
    await outside.context.close();

    const partial=await fixture(browser,{mode:"incomplete"});
    await partial.page.goto(origin+"/leaderboard");
    await partial.page.getByRole("heading",{name:"Portfolio Return % rankings unavailable"}).waitFor();
    assert.equal(await rankings(partial.page).count(),0);
    await personal(partial.page).getByText("Your rank is unavailable in this category.").waitFor();
    await shot(partial.page,"05-incomplete-data");
    await select(partial.page,"totalPnl");
    await partial.page.getByRole("heading",{name:"Total Profit / Loss rankings unavailable"}).waitFor();
    await button(partial.page,"View Portfolio Value").click();
    await rankings(partial.page).waitFor();
    const viewerRow=rankings(partial.page).locator("tbody tr").filter({hasText:"Nabil Saha"});
    assert.equal(await viewerRow.locator('td [aria-label="Unavailable"]:visible').count(),2);
    await partial.context.close();

    for (const mode of ["few","empty"]) {
      const test=await fixture(browser,{mode});
      await test.page.goto(origin+"/leaderboard");
      await personal(test.page).getByText("Your account is ineligible for this leaderboard.").waitFor();
      if (mode === "few") assert.equal(await test.page.getByRole("article").count(),1);
      else await test.page.getByText("No eligible traders are ranked yet.").waitFor();
      await test.context.close();
    }
    console.log("PASS leaderboard out-of-limit viewer, complete equity, null metrics, fewer than three, empty and ineligible states");

    const auto=await fixture(browser);
    await auto.page.clock.install();
    await auto.page.goto(origin+"/leaderboard");
    await rankings(auto.page).waitFor();
    await select(auto.page,"portfolioValue");
    await rankings(auto.page).waitFor();
    await auto.page.evaluate(() => {
      Object.defineProperty(document,"hidden",{configurable:true,get:() => true});
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await auto.page.clock.fastForward(61_000);
    assert.equal(auto.calls.length,2);
    const resumed=auto.page.waitForResponse(response => response.url().includes("sort=portfolioValue"));
    await auto.page.evaluate(() => {
      Object.defineProperty(document,"hidden",{configurable:true,get:() => false});
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await resumed;
    await auto.page.getByText("Refreshing rankings…").waitFor({state:"hidden"});
    const automatic=auto.page.waitForResponse(response => response.url().includes("sort=portfolioValue"));
    await auto.page.clock.fastForward(61_000);
    await automatic;
    assert.equal(auto.calls.length,4);
    await auto.context.close();

    const auth=await fixture(browser);
    auth.respond((sort,token) => token === "Bearer fixture-renewed" ?
      {json:result(sort)} : {status:401,json:{}});
    await auth.page.goto(origin+"/leaderboard");
    await rankings(auth.page).waitFor();
    assert.equal(auth.refreshes(),1);
    assert.equal(auth.calls.at(-1).auth,"Bearer fixture-renewed");
    auth.refreshStatus(401);
    auth.respond(() => ({status:401,json:{}}));
    await button(auth.page,"Refresh rankings").click();
    await auth.page.waitForURL("**/login");
    assert.equal(await rankings(auth.page).count(),0);
    assert.equal(auth.refreshes(),2);
    await auth.context.close();
    const recovery=await fixture(browser);
    recovery.respond(() => ({status:400,json:{message:"Internal validation context"}}));
    await recovery.page.goto(origin+"/leaderboard");
    await recovery.page.getByRole("alert").getByText("The ranking request was rejected. Try again.").waitFor();
    assert.equal(await recovery.page.getByText("Internal validation context").count(),0);
    recovery.respond(sort => ({json:result(sort)}));
    await button(recovery.page,"Refresh rankings").click();
    await rankings(recovery.page).waitFor();
    await recovery.page.evaluate(() => {
      localStorage.setItem("dse.session.revision","other-session");
      localStorage.removeItem("dse.accessToken");
      window.dispatchEvent(new StorageEvent("storage",{key:"dse.session.revision"}));
    });
    await recovery.page.waitForURL("**/login");
    assert.equal(await rankings(recovery.page).count(),0);
    await recovery.context.close();
    console.log("PASS leaderboard visible-minute refresh, hidden pause, expiry, invalid request recovery and session change");

    const dark=await fixture(browser,{theme:"dark"});
    await dark.page.goto(origin+"/leaderboard");
    await rankings(dark.page).waitFor();
    assert.equal(await dark.page.locator("html").getAttribute("data-theme"),"dark");
    await shot(dark.page,"06-dark-theme");
    await dark.context.close();
    for (const width of [320,375,768]) {
      const mobile=await fixture(browser,{width});
      await mobile.page.goto(origin+"/leaderboard");
      await rankings(mobile.page).waitFor();
      await resized(mobile.page);
      assert.equal(await rankings(mobile.page).getByText("-2.50%",{exact:true}).filter({visible:true}).count(),1);
      if(width===375) await shot(mobile.page,"07-mobile");
      assert.deepEqual(mobile.errors,[]);
      await mobile.context.close();
    }
    console.log("PASS leaderboard light/dark layout at 320, 375, 768 and 1440 pixels");
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});

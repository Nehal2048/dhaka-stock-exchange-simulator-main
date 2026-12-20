/* eslint-disable @typescript-eslint/no-require-imports */
// Synthetic read-only UI fixtures. All external traffic and financial API mutations blocked.
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const origin = "http://127.0.0.1:3107",
  out = process.env.DSE_SCREENSHOT_DIR,
  phase = process.env.DSE_CHART_PHASE || "after";
if (!out) throw new Error("Set DSE_SCREENSHOT_DIR");
fs.mkdirSync(out, { recursive: true });
const now = Date.parse("2026-11-17T12:00:00Z");
const balances = [
  "1000000.00",
  "1001500.00",
  "1001000.00",
  "1001000.01",
  "1001000.02",
  "1000500.00",
  "1003000.00",
  "1001000.00",
  "1020000.00",
  "1001000.00",
  "1001000.01",
  "1001000.00",
];
const cents = (value) => {
  const [whole, fraction] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction);
};
const delta = (i) => cents(balances[i]) - (i ? cents(balances[i - 1]) : 0n);
const amount = (i) => {
  const v = delta(i),
    abs = v < 0n ? -v : v;
  return (
    (v < 0n ? "-" : "") +
    abs / 100n +
    "." +
    (abs % 100n).toString().padStart(2, "0")
  );
};
const rows = balances.map((balanceAfter, i) => ({
  id: i === 11 ? "9007199254740993" : String(i + 1),
  balanceAfter,
  createdAt: new Date(
    now - 7 * 86400000 + (i === 4 ? 3 : i) * 12 * 3600000 + 3600000,
  )
    .toISOString()
    .replace(/\.\d{3}Z$/, ".123456Z"),
  amount: amount(i),
  type: i === 0 ? "initial_capital" : delta(i) < 0n ? "withdrawal" : "deposit",
  referenceId: "fixture-reference-" + i,
  note: null,
  idempotencyKey: null,
}));
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  try {
    for (const theme of ["light", "dark"])
      for (const width of [1440, 1024, 768, 390, 320]) {
        const context = await browser.newContext({
          viewport: { width, height: 1000 },
          hasTouch: width <= 390,
          reducedMotion: "reduce",
        });
        await context.addInitScript((theme) => {
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "synthetic");
        }, theme);
        const page = await context.newPage();
        await page.clock.install({ time: new Date(now) });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        let data = rows;
        await page.route("**/*", (route) => {
          const req = route.request(),
            url = new URL(req.url());
          if (url.pathname.startsWith("/api/")) {
            if (req.method() === "OPTIONS")
              return route.fulfill({
                status: 204,
                headers: {
                  "Access-Control-Allow-Origin": "*",
                  "Access-Control-Allow-Headers": "*",
                },
              });
            assert.equal(req.method(), "GET");
            const body =
              url.pathname === "/api/profile"
                ? {
                    id: "fixture",
                    name: "Chart review",
                    firstName: "Chart",
                    lastName: "Review",
                    email: "fixture@example.invalid",
                    avatarUrl: null,
                    role: "user",
                    aal: "aal1",
                    phone: null,
                    location: "Dhaka",
                  }
                : url.pathname === "/api/wallet/access"
                  ? {
                      allowed: true,
                      requiresMfa: false,
                      enrollmentRequired: false,
                      assurance: { currentLevel: "aal1", nextLevel: "aal1" },
                      factors: [],
                    }
                  : url.pathname === "/api/wallet/history"
                    ? data
                    : url.pathname === "/api/wallet"
                      ? {
                          ledgerBalance: "1001000.00",
                          availableBalance: "1001000.00",
                          reservedBalance: "0.00",
                          updatedAt: new Date(now).toISOString(),
                        }
                      : [];
            return route.fulfill({
              headers: { "Access-Control-Allow-Origin": "*" },
              contentType: "application/json",
              body: JSON.stringify(body),
            });
          }
          return url.origin === origin ? route.continue() : route.abort();
        });
        await page.goto(origin + "/wallet");
        const chart = page.getByRole("region", {
          name: "Wallet cash balance history",
          exact: true,
        });
        const points = chart.locator(".ledger-point");
        await points.last().waitFor();
        assert.equal(await points.count(), 12);
        assert.equal(await page.getByText("Reserved Cash", { exact: true }).count(), 0);
        assert.equal(await page.getByText("Realized Trading Performance", { exact: true }).count(), 0);
        await chart.scrollIntoViewIfNeeded();
        await chart.screenshot({
          path: path.join(out, phase + "-" + theme + "-" + width + ".png"),
        });
        if (phase === "before") {
          await context.close();
          continue;
        }
        const account = page.getByRole("button", { name: "Account menu" });
        await account.click();
        const themes = page.getByRole("radiogroup", { name: "Color theme" });
        const chosen = theme === "light" ? "Night" : "Day";
        const button = themes.getByRole("radio", {
          name: chosen,
          exact: true,
        });
        await button.focus();
        await page.keyboard.press("Enter");
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme === "light" ? "dark" : "light",
        );
        assert.equal(await button.getAttribute("aria-checked"), "true");
        // System preference remains the fallback when no explicit choice is stored.
        await page.evaluate(() => {
          localStorage.removeItem("dse.theme");
          window.dispatchEvent(new StorageEvent("storage", { key: "dse.theme" }));
        });
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.theme")),
          null,
        );
        await page.emulateMedia({ colorScheme: "dark" });
        await page.waitForFunction(
          () => document.documentElement.dataset.theme === "dark",
        );
        await themes
          .getByRole("radio", {
            name: theme === "light" ? "Day" : "Night",
            exact: true,
          })
          .click();
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.theme")),
          theme,
        );
        await account.click();
        await chart
          .getByRole("button", { name: "Cash movements", exact: true })
          .click();
        assert.equal(
          await chart.locator(".cash-movement-bars rect").count(),
          11,
        );
        assert.ok(await chart.locator(".cash-outflow").count());
        assert.ok(await chart.locator(".cash-inflow").count());
        if (width === 1440 || width === 390)
          await chart.screenshot({
            path: path.join(out, "movements-" + theme + "-" + width + ".png"),
          });
        await chart.getByLabel("Include initial capital").check();
        assert.equal(
          await chart.locator(".cash-movement-bars rect").count(),
          12,
        );
        await chart
          .getByRole("button", { name: "Balance history", exact: true })
          .click();
        assert.equal(
          await chart.evaluate((el) => el.scrollWidth <= el.clientWidth),
          true,
          "Chart must fit at " + width,
        );
        const box = await chart.boundingBox();
        assert.ok(box.width <= width);
        const svgBox = await chart
          .locator("svg.interactive-ledger-chart")
          .boundingBox();
        assert.ok(svgBox.height <= 300 && svgBox.height >= 200);
        assert.match(await chart.innerText(), /BDT 1,001,000.00/);
        assert.match(
          await chart.locator("path.chart-line").getAttribute("d"),
          /L /,
        );
        assert.doesNotMatch(
          await chart.locator("path.chart-line").getAttribute("d"),
          /[CQ]/,
        );
        const panel = page.getByRole("region", {
          name: "Selected ledger transaction",
          exact: true,
        });
        await points.last().hover();
        assert.equal(await panel.count(), 0);
        assert.equal(await chart.getByRole("tooltip").count(), 0);
        await points.first().focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(await panel.count(), 0);
        await page.keyboard.press("Enter");
        await panel.waitFor();
        const pinned = await panel.innerText();
        await points.last().hover();
        assert.equal(await panel.innerText(), pinned);
        await page.keyboard.press("Escape");
        assert.equal(await panel.count(), 0);
        const all = chart.locator("summary");
        await all.click();
        await chart
          .getByRole("button", { name: /^Select transaction 12,/ })
          .click();
        await panel.waitFor();
        assert.match(await panel.innerText(), /9007199254740993/);
        assert.match(await panel.innerText(), /123456 UTC/);
        await chart.screenshot({
          path: path.join(out, "details-" + theme + "-" + width + ".png"),
        });
        await chart
          .getByRole("button", { name: "Close details", exact: true })
          .click();
        const duplicate = points.nth(4);
        if (width <= 390) await duplicate.tap();
        else await duplicate.click();
        const one = await panel.innerText();
        if (width <= 390) await duplicate.tap();
        else await duplicate.click();
        assert.notEqual(await panel.innerText(), one);
        for (const period of ["1M", "1Y", "1W"]) {
          await chart
            .getByRole("button", { name: period, exact: true })
            .click();
          assert.equal(await points.count(), 12);
        }
        data = [rows[0]];
        await page.reload();
        await page.locator(".ledger-point").waitFor();
        assert.equal(await page.locator(".ledger-point").count(), 1);
        data = [];
        await page.reload();
        await page
          .getByText("No ledger events in this period.", { exact: false })
          .waitFor();
        data = Array.from({ length: 80 }, (_, i) => ({
          ...rows[0],
          id: String(i + 1),
          createdAt: new Date(now - (80 - i) * 60000).toISOString(),
        }));
        await page.reload();
        await page.locator(".ledger-point").last().waitFor();
        assert.equal(await page.locator(".ledger-point").count(), 80);
        assert.equal(
          await chart.evaluate((el) => el.scrollWidth <= el.clientWidth),
          true,
        );
        assert.deepEqual(errors, []);
        const pageOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        );
        assert.equal(
          pageOverflow,
          false,
          `Page overflows at ${width}px in ${theme} mode`,
        );
        const navigation = page.getByRole("navigation", {
          name: "Main navigation",
        });
        for (const name of [
          "Dashboard",
          "Companies",
          "Watchlist",
          "News",
          "Portfolio",
          "Wallet",
          "Profile",
        ]) {
          const link = navigation.getByRole("link", { name, exact: true });
          const bounds = await link.boundingBox();
          assert.ok(
            bounds && bounds.x >= 0 && bounds.x + bounds.width <= width,
            `${name} must fit in the viewport`,
          );
        }
        console.log(
          theme +
            " " +
            width +
            ": chart geometry/interactions/12,1,0,80 records passed; shared page header overflow=" +
            pageOverflow,
        );
        await context.close();
      }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

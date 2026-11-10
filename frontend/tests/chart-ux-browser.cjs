/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const origin = "http://127.0.0.1:3107",
  out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set private screenshot directory");
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  try {
    for (const theme of ["light", "dark"])
      for (const width of [1440, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          hasTouch: width === 390,
          reducedMotion: "reduce",
        });
        await context.addInitScript((theme) => {
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "synthetic");
        }, theme);
        const page = await context.newPage(),
          errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text());
        });
        const now = Date.now(),
          balances = [
            "1000000.00",
            "1000250.00",
            "1000150.00",
            "1000500.00",
            "1000499.99",
          ];
        let rows = balances.map((balanceAfter, i) => ({
          id: i === 4 ? "900719925474099312345" : String(9 + i),
          createdAt: new Date(now - (5 - i) * 3600000)
            .toISOString()
            .replace(/\.\d{3}Z$/, ".123456Z"),
          balanceAfter,
          type:
            i === 0
              ? "initial_capital"
              : i === 2 || i === 4
                ? "withdrawal"
                : "deposit",
          amount:
            i === 4
              ? "0.01"
              : i === 0
                ? "1000000.00"
                : i === 2
                  ? "100.00"
                  : i === 1
                    ? "250.00"
                    : "350.00",
          referenceId: "synthetic-reference-" + i,
        }));
        rows.push({
          ...rows[0],
          id: "1",
          createdAt: new Date(now - 45 * 86400000).toISOString(),
        });
        await page.route("**/*", (route) => {
          if (new URL(route.request().url()).pathname === "/api/wallet/access")
            return route.fulfill({
              contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify({
                allowed: true,
                requiresMfa: false,
                enrollmentRequired: false,
                assurance: { currentLevel: "aal1", nextLevel: "aal1" },
                factors: [],
              }),
            });

          const req = route.request(),
            url = new URL(req.url());
          if (url.pathname.startsWith("/api/")) {
            assert.equal(req.method(), "GET");
            let body;
            if (url.pathname === "/api/profile")
              body = {
                id: "11111111-1111-4111-8111-111111111111",
                name: "Chart Review",
                email: "review@example.invalid",
                firstName: "Chart",
                lastName: "Review",
                location: "Dhaka",
                phone: null,
                avatarUrl: null,
                role: "user",
                aal: "aal1",
              };
            else if (url.pathname.endsWith("/history")) body = rows;
            else
              body = {
                ledgerBalance: "1000499.99",
                availableBalance: "1000499.99",
                reservedBalance: "0.00",
                updatedAt: new Date(now).toISOString(),
              };
            return route.fulfill({
              contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify(body),
            });
          }
          if (url.origin !== origin) return route.abort();
          return route.continue();
        });
        await page.goto(origin + "/wallet");
        const chart = page.getByRole("region", {
            name: "Wallet cash balance history",
            exact: true,
          }),
          points = chart.locator(".ledger-point"),
          panel = page.getByRole("region", {
            name: "Selected ledger transaction",
            exact: true,
          });
        await points.first().waitFor();
        assert.equal(await points.count(), 5);
        const shot = (state) =>
          chart.screenshot({
            path: path.join(out, `ledger-${state}-${theme}-${width}.png`),
          });
        assert.equal(await panel.count(), 0);
        assert.equal(await chart.locator("details").getAttribute("open"), null);
        await shot("default");
        await points.last().hover();
        assert.equal(await page.getByRole("tooltip").count(), 0);
        assert.equal(await panel.count(), 0);
        assert.equal(await points.locator("title").count(), 0);
        await shot("hover");
        await points.first().focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(await panel.count(), 0);
        await page.keyboard.press("Space");
        await panel.waitFor();
        assert.equal(await panel.count(), 1);
        const selected = await panel.locator("dl").innerText();
        await points.last().hover();
        assert.equal(await panel.locator("dl").innerText(), selected);
        const period = chart.getByRole("group", { name: "History period" });
        for (const name of ["1M", "1Y", "1W"]) {
          await period.getByRole("button", { name, exact: true }).click();
          assert.equal(await panel.locator("dl").innerText(), selected);
        }
        await page
          .getByRole("button", { name: "Next point", exact: true })
          .click();
        assert.notEqual(await panel.locator("dl").innerText(), selected);
        await page
          .getByRole("button", { name: "Previous point", exact: true })
          .click();
        assert.equal(await panel.locator("dl").innerText(), selected);
        await chart.locator("summary").click();
        const summaries = chart.getByRole("list", {
          name: "Recorded transaction summaries",
        });
        assert.equal(
          await summaries.evaluate((el) => el.scrollHeight > el.clientHeight),
          false,
        );
        const last = chart.getByRole("button", {
          name: /^Select transaction 5,/,
        });
        if (width === 390) await last.tap();
        else await last.click();
        assert.equal(await chart.locator(".ledger-event-details").count(), 1);
        assert.match(await panel.innerText(), /900719925474099312345/);
        assert.match(await panel.innerText(), /0.01/);
        assert.match(await panel.innerText(), /123456 UTC/);
        await chart.locator("summary").click();
        await shot("selected");
        await page
          .getByRole("button", { name: "Close details", exact: true })
          .click();
        assert.equal(await panel.count(), 0);
        await period.getByRole("button", { name: "1Y", exact: true }).click();
        await points.first().focus();
        await page.keyboard.press("Enter");
        await panel.waitFor();
        await period.getByRole("button", { name: "1W", exact: true }).click();
        assert.equal(await panel.count(), 0);
        await points.first().focus();
        await page.keyboard.press("Enter");
        await panel.waitFor();
        await page.keyboard.press("Escape");
        assert.equal(await panel.count(), 0);
        rows = Array.from({ length: 80 }, (_, i) => ({
          ...rows[0],
          id: String(i + 1),
          createdAt: new Date(now - (80 - i) * 60000).toISOString(),
        }));
        await page.reload();
        await page.locator(".ledger-point").first().waitFor();
        await chart.locator("summary").click();
        assert.equal(
          await summaries.evaluate((el) => el.scrollHeight > el.clientHeight),
          true,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        assert.deepEqual(errors, []);
        console.log(
          `PASS chart no-hover, one panel, exact values, ranges, keyboard/touch, 5/80-event lists ${theme} ${width}`,
        );
        await context.close();
      }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

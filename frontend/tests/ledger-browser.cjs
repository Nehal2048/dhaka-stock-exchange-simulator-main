/* eslint-disable @typescript-eslint/no-require-imports */
// Synthetic browser + actual read RPC in disposable PostgreSQL. External API traffic blocked.
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
require("../../backend/node_modules/reflect-metadata");
const {
  LedgerController,
} = require("../../backend/dist/controllers/ledger.controller");
const { LedgerModel } = require("../../backend/dist/models/ledger.model");
const config = require("../../backend/dist/config");
const {
  setup,
  rpc,
  owner,
} = require("../../backend/tests/database/ledger-db-fixture.cjs");
const { PGlite } = require(process.env.DSE_PGLITE_PATH);
const origin = "http://127.0.0.1:3107",
  out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set DSE_SCREENSHOT_DIR");
fs.mkdirSync(out, { recursive: true });
process.env.LEDGER_CURSOR_SECRET =
  "synthetic-browser-test-only-not-a-production-secret";
(async () => {
  const db = new PGlite();
  await setup(db);
  await db.exec(
    fs.readFileSync(
      path.join(
        __dirname,
        "../../backend/proposals/ledger/01_ledger_read_page.up.sql",
      ),
      "utf8",
    ),
  );
  await db.exec(`
 INSERT INTO trades VALUES
 (50,'${owner}','GP','sell',10,100,4,996,16,statement_timestamp()-interval '2 hours','recent-sell'),
 (51,'${owner}','BATBC','buy',1,99.60,0.40,100,NULL,statement_timestamp()-interval '3 days','recent-buy');
 INSERT INTO wallet_transactions(id,user_id,type,amount,balance_after,note,created_at,idempotency_key) VALUES
 (50,'${owner}','sell',996,1000396,NULL,statement_timestamp()-interval '2 hours','trade:recent-sell'),
 (51,'${owner}','buy',-100,999900,NULL,statement_timestamp()-interval '3 days','trade:recent-buy'),
 (52,'${owner}','deposit',25000.50,1025396.50,'Virtual cash deposit',statement_timestamp()-interval '1 hour',NULL),
 (53,'${owner}','withdrawal',-500,999400,NULL,statement_timestamp()-interval '4 days',NULL),
 (54,'${owner}','initial_capital',1000000,1000000,'Starting virtual capital',statement_timestamp()-interval '5 days',NULL);
 `);
  config.supabase = () => ({
    rpc: (name, args) => {
      assert.equal(name, "ledger_read_page");
      return {
        abortSignal: async () => ({ data: await rpc(db, args), error: null }),
      };
    },
  });
  const controller = new LedgerController(new LedgerModel());
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  const results = [];
  try {
    for (const theme of ["light", "dark"])
      for (const width of [1440, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: width === 390 ? 844 : 1000 },
          hasTouch: width === 390,
        });
        await context.addInitScript((theme) => {
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "synthetic-owner");
        }, theme);
        const page = await context.newPage(),
          errors = [];
        let mode = "normal",
          denied = false;
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", async (route) => {
          const req = route.request(),
            url = new URL(req.url());
          if (url.origin === origin) return route.continue();
          if (url.pathname.startsWith("/api/")) {
            if (req.method() === "OPTIONS")
              return route.fulfill({
                status: 204,
                headers: {
                  "Access-Control-Allow-Origin": "*",
                  "Access-Control-Allow-Headers": "*",
                },
              });
            assert.equal(req.method(), "GET", "Only read API requests allowed");
            const reply = (status, body) =>
              route.fulfill({
                status,
                headers: {
                  "Access-Control-Allow-Origin": "*",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
              });
            if (url.pathname === "/api/alerts/unread") return reply(200, { count: 0 });
            if (["/api/profile", "/api/auth/me"].includes(url.pathname))
              return reply(200, {
                id: owner,
                name: "Toha · Preview",
                firstName: "Toha",
                lastName: "Preview",
                email: "preview@example.invalid",
                role: "user",
                aal: "aal2",
                phone: null,
                avatarUrl: null,
                emailVerified: true,
                location: "Dhaka",
              });
            if (url.pathname === "/api/wallet/access")
              return reply(200, {
                allowed: !denied,
                requiresMfa: denied,
                enrollmentRequired: false,
                assurance: {
                  currentLevel: denied ? "aal1" : "aal2",
                  nextLevel: "aal2",
                },
                factors: [{ id: "factor", friendlyName: "Test authenticator" }],
              });
            if (url.pathname.startsWith("/api/ledger")) {
              if (mode === "error")
                return reply(503, { message: "Synthetic source read failed" });
              if (mode === "race" && url.searchParams.get("symbol") === "GP")
                await new Promise((resolve) => setTimeout(resolve, 350));
              try {
                const q = Object.fromEntries(url.searchParams);
                const result =
                  url.pathname === "/api/ledger"
                    ? await controller.getLedger({ user: { id: owner } }, q)
                    : await controller.getRecord(
                        { user: { id: owner } },
                        decodeURIComponent(
                          url.pathname.slice("/api/ledger/".length),
                        ),
                        q,
                      );
                return reply(200, result);
              } catch (error) {
                return reply(error.status || 500, { message: error.message });
              }
            }
            throw new Error("Unexpected API: " + url.pathname);
          }
          return url.origin === origin ? route.continue() : route.abort();
        });
        await page.goto(origin + "/ledger");
        await page
          .getByRole("heading", { name: "Recorded movements", exact: true })
          .waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "1M", exact: true })
            .getAttribute("aria-pressed"),
          "true",
        );
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.screenshot({
          path: path.join(out, "ledger-" + theme + "-" + width + ".png"),
          fullPage: true,
        });
        const opener = page
          .getByRole("button", { name: "View shares:50", exact: true })
          .filter({ visible: true });
        await opener.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("dialog", { name: "SELL", exact: true }).waitFor();
        let dialog = page.getByRole("dialog");
        assert.match(await dialog.innerText(), /Settlement status\s+verified/);
        await page.screenshot({
          path: path.join(
            out,
            "ledger-details-" + theme + "-" + width + ".png",
          ),
        });
        await page
          .getByRole("button", { name: /View related cash settlement/ })
          .click();
        await page
          .getByRole("button", { name: /View related trade/ })
          .waitFor();
        assert.match(await page.getByRole("dialog").innerText(), /cash:50/);
        await page
          .getByRole("button", { name: "Close record details" })
          .focus();
        await page.keyboard.press("Shift+Tab");
        assert.equal(
          await page
            .getByRole("button", { name: /View related trade/ })
            .evaluate((e) => e === document.activeElement),
          true,
        );
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(
          await opener.evaluate((e) => e === document.activeElement),
          true,
        );
        for (const period of ["1D", "1W", "1Y", "1M"]) {
          await page.getByRole("button", { name: period, exact: true }).click();
          await page
            .getByRole("heading", { name: "Recorded movements", exact: true })
            .waitFor();
          assert.equal(
            await page
              .getByRole("button", { name: period, exact: true })
              .getAttribute("aria-pressed"),
            "true",
          );
        }
        await page.getByLabel("From (UTC)", { exact: true }).fill("2021-01-01");
        await page
          .getByLabel("To (UTC, inclusive)", { exact: true })
          .fill("2021-01-01");
        await page
          .getByRole("button", { name: "Apply filters", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Recorded movements", exact: true })
          .waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "Custom", exact: true })
            .getAttribute("aria-pressed"),
          "true",
        );
        await page
          .getByRole("button", { name: "All Time", exact: true })
          .click();
        await page
          .getByRole("heading", { name: "Recorded movements", exact: true })
          .waitFor();
        await page.getByRole("button", { name: "Next", exact: true }).click();
        await page.getByText(/Page 2 ·/).waitFor();
        await page
          .getByRole("button", { name: "Previous", exact: true })
          .click();
        await page.getByText(/Page 1 ·/).waitFor();
        await page.getByRole("button", { name: "Reset", exact: true }).click();
        await page
          .getByRole("heading", { name: "Recorded movements", exact: true })
          .waitFor();
        mode = "race";
        await page.getByLabel("Company symbol").fill("GP");
        await page
          .getByRole("button", { name: "Apply filters", exact: true })
          .click();
        await page.getByText("Loading recorded movements…").waitFor();
        await page.getByLabel("Company symbol").fill("BATBC");
        await page
          .getByRole("button", { name: "Apply filters", exact: true })
          .click();
        await page
          .getByRole("button", { name: "View shares:51", exact: true })
          .filter({ visible: true })
          .waitFor();
        await new Promise((resolve) => setTimeout(resolve, 400));
        assert.equal(
          await page
            .getByRole("button", { name: "View shares:50", exact: true })
            .count(),
          0,
        );
        mode = "normal";
        await page.getByLabel("Company symbol").fill("MISSING");
        await page
          .getByRole("button", { name: "Apply filters", exact: true })
          .click();
        await page
          .getByText("No recorded movements match these filters.")
          .waitFor();
        mode = "error";
        await page.getByRole("button", { name: "Reset", exact: true }).click();
        await page
          .getByRole("alert")
          .filter({ hasText: "Synthetic source read failed" })
          .waitFor();
        mode = "normal";
        await page.getByRole("button", { name: "Retry ledger" }).click();
        await page
          .getByRole("heading", { name: "Recorded movements", exact: true })
          .waitFor();
        denied = true;
        await page.evaluate(() =>
          window.dispatchEvent(new Event("dse:wallet-step-up-required")),
        );
        await page
          .getByRole("heading", { name: "Verify your authenticator." })
          .waitFor();
        assert.equal(
          await page
            .getByRole("heading", { name: "Recorded movements", exact: true })
            .count(),
          0,
        );
        assert.deepEqual(errors, []);
        results.push(
          theme +
            " " +
            width +
            ": periods/custom, real SQL filters/cursors, details/related, keyboard, stale responses, retry, MFA passed",
        );
        await context.close();
      }
    console.log(results.join("\n"));
    console.log("Screenshots: " + out);
  } finally {
    await browser.close();
    await db.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

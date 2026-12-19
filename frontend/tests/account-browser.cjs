/* eslint-disable @typescript-eslint/no-require-imports */
// Run against the local Next app only. Every API request is intercepted; no backend is started.
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:3107";
const out = process.env.DSE_SCREENSHOT_DIR;
if (!out)
  throw new Error("Set DSE_SCREENSHOT_DIR to a private local output folder");
fs.mkdirSync(out, { recursive: true });
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "UI Test Account",
  firstName: "UI",
  lastName: "Test Account",
  email: "ui-test@example.invalid",
  phone: null,
  location: "Dhaka",
  emailVerified: true,
  role: "user",
  aal: "aal1",
  avatarUrl: null,
  updatedAt: null,
  lastSignInAt: null,
};
const now = Date.now();
const rows = [
  {
    id: "b",
    referenceId: "test-b",
    amount: "-100.00",
    balanceAfter: "100000.00",
    type: "withdrawal",
    note: null,
    createdAt: new Date(now - 3600000).toISOString(),
  },
  {
    id: "a",
    referenceId: "test-a",
    amount: "100.00",
    balanceAfter: "100100.00",
    type: "deposit",
    note: null,
    createdAt: new Date(now - 86400000).toISOString(),
  },
];
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  const results = [];
  try {
    for (const theme of ["light", "dark"])
      for (const width of [1440, 1024, 768, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: width === 390 ? 844 : 900 },
          reducedMotion: "reduce",
        });
        await context.addInitScript((theme) => {
          if (!localStorage.getItem("dse.theme"))
            localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "mock-token");
          localStorage.setItem("dse.refreshToken", "mock-refresh");
        }, theme);
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        let mode = "normal";
        let securityCalls = 0;
        let stepped = false;
        let removedFactor = false;
        let removalCalls = 0;
        let writes = 0;
        await page.route("**/*", async (route) => {
          const req = route.request();
          const u = new URL(req.url());
          if (u.pathname.startsWith("/api/")) {
            let body;
            try {
              body = req.postDataJSON();
            } catch {}
            if (req.method() === "OPTIONS")
              return route.fulfill({
                status: 204,
                headers: {
                  "Access-Control-Allow-Origin": "*",
                  "Access-Control-Allow-Headers": "*",
                  "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
                },
              });
            let data;
            let status = 200;
            if (u.pathname === "/api/profile")
              data = { ...user, aal: stepped ? "aal2" : "aal1" };
            else if (u.pathname === "/api/wallet/access")
              data = {
                allowed: true,
                requiresMfa: false,
                enrollmentRequired: false,
                assurance: { currentLevel: "aal1", nextLevel: "aal1" },
                factors: [],
              };
            else if (u.pathname === "/api/wallet")
              data = {
                userId: user.id,
                ledgerBalance: "100000.00",
                availableBalance: "100000.00",
                reservedBalance: "0.00",
                updatedAt: new Date(now).toISOString(),
              };
            else if (u.pathname === "/api/wallet/history") {
              if (mode === "error") {
                status = 503;
                data = { message: "Mock history unavailable" };
              } else
                data =
                  mode === "empty"
                    ? []
                    : mode === "single"
                      ? rows.slice(0, 1)
                      : mode === "invalid"
                        ? [{ ...rows[0], balanceAfter: "invalid" }]
                        : rows;
            } else if (u.pathname === "/api/profile/security") {
              securityCalls++;
              const factorStatus = {
                factors: removedFactor
                  ? []
                  : [
                      {
                        id: "mock-factor",
                        status: "verified",
                        friendly_name: "Test Authenticator",
                      },
                    ],
                assurance: {
                  currentLevel: stepped ? "aal2" : "aal1",
                  nextLevel: removedFactor ? "aal1" : "aal2",
                },
              };
              if (body?.action === "status") data = factorStatus;
              else if (body?.action === "verify") {
                stepped = true;
                data = {
                  accessToken: "mock-aal2",
                  refreshToken: "mock-refresh-aal2",
                };
              } else if (body?.action === "unenroll") {
                removalCalls++;
                await new Promise((r) => setTimeout(r, 350));
                if (!stepped) {
                  status = 403;
                  data = {
                    message:
                      "Verify a fresh authenticator code before removing this factor.",
                  };
                } else {
                  removedFactor = true;
                  stepped = false;
                  data = {
                    removed: true,
                    reauthenticationRequired: false,
                    message:
                      "Authenticator removed. Session and enrollment status refreshed.",
                    session: {
                      accessToken: "mock-after-removal",
                      refreshToken: "mock-after-refresh",
                    },
                    status: {
                      factors: [],
                      assurance: { currentLevel: "aal1", nextLevel: "aal1" },
                    },
                  };
                }
              } else {
                status = 400;
                data = {
                  message: "Auth operation blocked by isolated browser test",
                };
              }
            } else if (
              u.pathname === "/api/wallet/deposit" ||
              u.pathname === "/api/wallet/withdraw"
            ) {
              writes++;
              await new Promise((r) => setTimeout(r, 350));
              status = 503;
              data = {
                message: "Mock uncertain outcome. Retry the same request.",
              };
            } else {
              status = 400;
              data = { message: "Operation blocked by isolated UI test" };
            }
            return route.fulfill({
              status,
              headers: { "Access-Control-Allow-Origin": "*" },
              contentType: "application/json",
              body: JSON.stringify(data),
            });
          }
          if (u.origin !== origin) return route.abort();
          return route.continue();
        });
        for (const [name, url] of [
          ["wallet", "/wallet"],
          ["security", "/profile/security"],
          ["overview", "/profile"],
          ["profile-edit", "/profile/edit"],
        ]) {
          await page.goto(origin + url);
          await page.getByRole("heading", { level: 1 }).waitFor();
          await page.waitForTimeout(350);
          if (name === "wallet" || name === "overview") {
            assert.equal(
              await page
                .locator(".chart-line")
                .evaluate((el) => getComputedStyle(el).stroke !== "none"),
              true,
              "chart styles applied",
            );
            await page.getByRole("group", { name: "History period" }).waitFor();
            for (const range of ["1W", "1M", "1Y"]) {
              await page
                .getByRole("button", { name: range, exact: true })
                .first()
                .click();
              assert.equal(
                await page
                  .getByRole("button", { name: range, exact: true })
                  .first()
                  .getAttribute("aria-pressed"),
                "true",
              );
              if (name === "overview" && (width === 390 || width === 1440)) {
                await page.evaluate(() => scrollTo(0, 0));
                await page.screenshot({
                  path: path.join(
                    out,
                    `overview-${theme}-${width}-${range}.png`,
                  ),
                  fullPage: true,
                });
              }
            }
          }
          if (name === "security") {
            await page
              .getByRole("button", { name: "Load authenticators" })
              .click();
            await page
              .getByText("1 authenticator(s)", { exact: true })
              .waitFor();
            assert.equal(securityCalls, 1);
          }
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
            `${name}/${theme}/${width} horizontal overflow`,
          );
          const navigation = page.getByRole("navigation", { name: "Main navigation" });
          await navigation.getByRole("link", {
            name: url.startsWith("/wallet") ? "Wallet" : "Profile",
            exact: true,
          }).waitFor();
          assert.equal(await navigation.locator('[aria-current="page"]').count(), 1);
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: path.join(out, `${name}-${theme}-${width}.png`),
            fullPage: true,
          });
          results.push(`PASS ${name} ${theme} ${width}`);
          if (name === "security") {
            let dialogSeen = false;
            page.once("dialog", async (dialog) => {
              assert.match(dialog.message(), /no longer work/);
              dialogSeen = true;
              await dialog.dismiss();
            });
            await page
              .getByRole("button", {
                name: "Remove selected authenticator",
                exact: true,
              })
              .click();
            assert.equal(dialogSeen, true);
            assert.equal(removalCalls, 0);
            page.once("dialog", (dialog) => dialog.accept());
            await page
              .getByRole("button", {
                name: "Remove selected authenticator",
                exact: true,
              })
              .click();
            await page
              .getByRole("button", { name: "Removing authenticator…" })
              .waitFor();
            await page
              .getByRole("alert")
              .filter({ hasText: "Verify a fresh" })
              .waitFor();
            assert.equal(removalCalls, 1);
            await page
              .getByLabel("Six-digit code", { exact: true })
              .fill("123456");
            await page
              .getByRole("button", {
                name: "Verify authenticator",
                exact: true,
              })
              .click();
            await page
              .getByText("Current session: aal2", { exact: true })
              .waitFor();
            page.once("dialog", (dialog) => dialog.accept());
            await page
              .getByRole("button", {
                name: "Remove selected authenticator",
                exact: true,
              })
              .click();
            await page
              .getByText("No authenticator enrolled", { exact: true })
              .waitFor();
            await page
              .getByText("Current session: aal1", { exact: true })
              .waitFor();
            assert.equal(removalCalls, 2);
            assert.equal(
              await page
                .getByRole("button", {
                  name: "Remove selected authenticator",
                  exact: true,
                })
                .isDisabled(),
              true,
            );
            await page.evaluate(() => scrollTo(0, 0));
            await page.screenshot({
              path: path.join(out, `mfa-removed-${theme}-${width}.png`),
              fullPage: true,
            });
            results.push(
              `PASS MFA cancellation, step-up denial, verification, removal and refreshed AAL ${theme} ${width}`,
            );
          }
        }
        // Keyboard focus and theme persistence, with no live requests.
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(() => document.activeElement !== document.body),
          true,
        );
        await page.getByRole("button", { name: "Account menu" }).click();
        await page
          .getByRole("radio", {
            name: theme === "light" ? "Night" : "Day",
          })
          .click();
        await page.reload();
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme === "light" ? "dark" : "light",
        );
        await page.getByRole("button", { name: "Account menu" }).click();
        await page
          .getByRole("radio", {
            name: theme === "light" ? "Day" : "Night",
          })
          .click();
        if (width === 390) {
          await page.goto(origin + "/wallet");
          await page.getByPlaceholder("0.00").fill("0.01");
          await page
            .getByRole("button", { name: "Review deposit", exact: true })
            .click();
          await page.getByText(/Confirm deposit of/).waitFor();
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: path.join(out, `review-${theme}.png`),
            fullPage: true,
          });
          await page
            .getByRole("button", { name: "Confirm transaction" })
            .click();
          await page.getByRole("button", { name: "Processing…" }).waitFor();
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: path.join(out, `pending-${theme}.png`),
            fullPage: true,
          });
          await page
            .getByRole("alert")
            .filter({ hasText: "Mock uncertain" })
            .waitFor();
          await page.reload();
          await page
            .getByRole("button", { name: "Retry same request" })
            .waitFor();
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: path.join(out, `recovery-${theme}.png`),
            fullPage: true,
          });
          assert.equal(writes, 1);
        }
        if (width === 390) {
          for (const state of ["empty", "single", "invalid", "error"]) {
            mode = state;
            await page.goto(origin + "/wallet");
            if (state === "empty")
              await page
                .getByText("No ledger events in this period.", { exact: true })
                .waitFor();
            if (state === "single") {
              await page.locator(".chart-dot").waitFor();
              assert.equal(await page.locator(".chart-dot").count(), 1);
              assert.equal(await page.locator(".chart-line").count(), 0);
            }
            if (state === "invalid")
              await page
                .getByText("History contains invalid data. Chart unavailable.")
                .waitFor();
            if (state === "error")
              await page
                .getByText("History unavailable. No balance is estimated.")
                .waitFor();
            await page.evaluate(() => scrollTo(0, 0));
            await page.screenshot({
              path: path.join(out, `history-${state}-${theme}.png`),
              fullPage: true,
            });
          }
          mode = "normal";
          await page.goto(origin + "/profile/edit");
          let confirmed = false;
          page.once("dialog", async (dialog) => {
            assert.match(dialog.message(), /Older avatars/);
            confirmed = true;
            await dialog.dismiss();
          });
          await page
            .getByRole("button", { name: "Remove picture", exact: true })
            .click();
          assert.equal(confirmed, true);
          await page.goto(origin + "/wallet");
          await page.evaluate(() => sessionStorage.clear());
          await page.reload();
          await page
            .getByRole("button", { name: "Withdraw", exact: true })
            .click();
          await page.getByPlaceholder("0.00").fill("1.00");
          await page
            .getByRole("button", { name: "Review withdrawal", exact: true })
            .click();
          await page.getByText(/Confirm withdrawal of/).waitFor();
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({
            path: path.join(out, `withdraw-review-${theme}.png`),
            fullPage: true,
          });
          results.push(
            `PASS edge states, avatar confirmation and withdrawal review ${theme}`,
          );
        }
        assert.equal(
          await page
            .getByRole("heading", { level: 1 })
            .evaluate((el) => getComputedStyle(el).animationName),
          "none",
        );
        assert.deepEqual(errors, []);
        await context.close();
      }
    fs.writeFileSync(
      path.join(out, "results.txt"),
      results.join("\n") +
        "\nPASS theme persistence, keyboard focus, reduced-motion, mock pending recovery; no live backend used\n",
    );
    console.log(results.join("\n"));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

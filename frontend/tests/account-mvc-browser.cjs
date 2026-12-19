/* eslint-disable @typescript-eslint/no-require-imports */
// Real local Next.js Views; all API traffic is synthetic and every other origin is blocked.
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const origin = "http://127.0.0.1:3107";
const out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set a private DSE_SCREENSHOT_DIR");
fs.mkdirSync(out, { recursive: true });
(async () => {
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
          viewport: { width, height: width === 390 ? 844 : 900 },
          reducedMotion: "reduce",
          hasTouch: width === 390,
        });
        await context.addInitScript((theme) => {
          if (!localStorage.getItem("dse.uiTest.initialized")) {
            localStorage.setItem("dse.theme", theme);
            localStorage.setItem("dse.accessToken", "mock-access");
            localStorage.setItem("dse.refreshToken", "mock-refresh");
            localStorage.setItem("dse.uiTest.initialized", "1");
          }
        }, theme);
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const user = {
          id: "11111111-1111-4111-8111-111111111111",
          name: "UI Test Account",
          firstName: "UI",
          lastName: "Test Account",
          phone: null,
          email: "ui-test@example.invalid",
          location: "Dhaka",
          role: "user",
          aal: "aal1",
          avatarUrl: null,
          emailVerified: true,
          lastSignInAt: null,
          updatedAt: null,
        };
        const factorId = "22222222-2222-4222-8222-222222222222";
        let factor = null,
          aal = "aal1",
          saveError = false,
          uploads = 0,
          deletes = 0,
          refreshes = 0,
          expireOnce = false,
          expireAll = false,
          cashMode = "error",
          held = null;
        const cash = [];
        const now = Date.now();
        const history = [
          {
            id: "10",
            referenceId: "mock-ref-10",
            type: "deposit",
            amount: "1.00",
            balanceAfter: "100000.00",
            createdAt: new Date(now - 86400000).toISOString(),
            note: null,
          },
          {
            id: "9",
            referenceId: "mock-ref-9",
            type: "initial_capital",
            amount: "99999.00",
            balanceAfter: "99999.00",
            createdAt: new Date(now - 172800000).toISOString(),
            note: null,
          },
        ];
        history[1].createdAt = history[1].createdAt.replace(
          /\.\d{3}Z$/,
          ".123000Z",
        );
        history[0].createdAt = history[1].createdAt;
        history[0].amount = "0.01";
        history[0].balanceAfter = "99999.01";
        history.push({
          ...history[0],
          id: "900719925474099312345",
          referenceId: "microsecond-reference",
          amount: "0.01",
          balanceAfter: "99999.02",
          createdAt: history[0].createdAt.replace(/\.\d+Z$/, ".123456Z"),
        });
        await page.route("**/*", async (route) => {
          const request = route.request(),
            url = new URL(request.url());
          if (url.pathname === "/mock-avatar.png")
            return route.fulfill({
              contentType: "image/png",
              body: Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAABC0lEQVR4nO3RAQ3DQAADsSczKEVRFKM1JINVGKl0lg5AIp/PfWnYmS+IBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A4AgHavAPj/vqvm3wEAADAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACsvwMAAGAeAAAAAAAAAAAAAAAAAAAA0AIoBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A7AtQV4AISiOHY+EVAtAAAAAElFTkSuQmCC",
                "base64",
              ),
            });
          if (!url.pathname.startsWith("/api/") ||
              (url.origin === origin && url.pathname === "/api/guest-session")) {
            if (url.origin !== origin) return route.abort();
            return route.continue();
          }
          const fulfill = (data, status = 200) =>
            route.fulfill({
              status,
              contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify(data),
            });
          if (request.method() === "OPTIONS")
            return route.fulfill({
              status: 204,
              headers: {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Headers": "*",
                "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
              },
            });
          let body;
          try {
            body = request.postDataJSON();
          } catch {}
          if (url.pathname === "/api/auth/refresh") {
            refreshes++;
            return expireAll
              ? fulfill({ message: "Please log in" }, 401)
              : fulfill({
                  accessToken: "mock-refreshed-access",
                  refreshToken: "mock-refreshed-refresh",
                });
          }
          if (url.pathname === "/api/auth/me")
            return expireAll ? fulfill({ message: "Please log in" }, 401) : fulfill({ ...user, aal });
          if (url.pathname === "/api/profile") {
            if (expireAll || expireOnce) {
              expireOnce = false;
              return fulfill({ message: "Please log in" }, 401);
            }
            if (request.method() === "PATCH") {
              if (saveError)
                return fulfill(
                  { message: "Mock profile validation failure" },
                  400,
                );
              assert.equal(body.phone, "");
              Object.assign(user, body);
              return fulfill({ message: "Profile saved" });
            }
            return fulfill({ ...user, aal });
          }
          if (url.pathname === "/api/profile/avatar") {
            uploads++;
            user.avatarUrl = origin + "/mock-avatar.png";
            return fulfill({ message: "Avatar saved" });
          }
          if (url.pathname === "/api/profile/avatar/delete") {
            deletes++;
            user.avatarUrl = null;
            return fulfill({ message: "Avatar removed", cleanupPending: true });
          }
          if (url.pathname === "/api/profile/security") {
            const status = () => ({
              factors: factor ? [factor] : [],
              assurance: {
                currentLevel: aal,
                nextLevel: factor ? "aal2" : aal,
              },
            });
            if (body.action === "status") return fulfill(status());
            if (body.action === "enroll") {
              factor = {
                id: factorId,
                status: "unverified",
                friendly_name: "Test Authenticator",
              };
              return fulfill({
                id: factorId,
                totp: { secret: "SYNTHETIC-SETUP-ONLY" },
              });
            }
            if (body.action === "verify") {
              if (body.code === "000000")
                return fulfill(
                  { message: "Authenticator verification failed" },
                  400,
                );
              assert.equal(body.factorId, factorId);
              aal = "aal2";
              factor.status = "verified";
              return fulfill({
                accessToken: "mock-aal2",
                refreshToken: "mock-aal2-refresh",
              });
            }
            if (body.action === "unenroll") {
              assert.equal(aal, "aal2");
              factor = null;
              aal = "aal1";
              return fulfill({
                removed: true,
                reauthenticationRequired: false,
                message:
                  "Authenticator removed. Session and enrollment status refreshed.",
                session: {
                  accessToken: "mock-after-removal",
                  refreshToken: "mock-after-removal-refresh",
                },
                status: status(),
              });
            }
          }
          if (url.pathname === "/api/wallet/access")
            return fulfill({
              allowed: true,
              requiresMfa: false,
              enrollmentRequired: false,
              assurance: { currentLevel: "aal1", nextLevel: "aal1" },
              factors: [],
            });
          if (url.pathname === "/api/wallet")
            return fulfill({
              userId: user.id,
              ledgerBalance: "100000.00",
              availableBalance: "100000.00",
              reservedBalance: "0.00",
              updatedAt: new Date(now).toISOString(),
            });
          if (url.pathname === "/api/wallet/history") return fulfill(history);
          if (
            ["/api/wallet/deposit", "/api/wallet/withdraw"].includes(
              url.pathname,
            )
          ) {
            cash.push({ path: url.pathname, ...body });
            assert.deepEqual(Object.keys(body).sort(), [
              "amount",
              "idempotencyKey",
            ]);
            if (cashMode === "hold")
              return new Promise((resolve) => {
                held = { route, resolve };
              });
            if (cashMode === "error")
              return fulfill(
                { message: "Mock uncertain cash outcome. Retry same request." },
                503,
              );
            return fulfill({
              id: "11",
              referenceId: "33333333-3333-4333-8333-333333333333",
              idempotencyKey: body.idempotencyKey,
              type: url.pathname.endsWith("withdraw")
                ? "withdrawal"
                : "deposit",
              amount: body.amount,
              balanceAfter: "100000.00",
              createdAt: new Date(now).toISOString(),
              note: null,
            });
          }
          return fulfill(
            { message: "Unexpected API call blocked by isolated test" },
            400,
          );
        });
        // Profile requests, validation/error feedback, avatar upload and owner deletion confirmation.
        await page.goto(origin + "/profile/edit");
        await page.getByLabel("First name", { exact: true }).fill("Mira");
        await page.getByLabel("Last name", { exact: true }).fill("Test");
        await page
          .getByLabel("Bangladeshi mobile number", { exact: true })
          .fill("");
        await page
          .getByRole("button", { name: "Save profile", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Profile saved" })
          .waitFor();
        saveError = true;
        await page
          .getByRole("button", { name: "Save profile", exact: true })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "Mock profile validation failure" })
          .waitFor();
        saveError = false;
        const file = page.getByLabel("Choose avatar", { exact: true });
        await file.setInputFiles({
          name: "test.png",
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAABC0lEQVR4nO3RAQ3DQAADsSczKEVRFKM1JINVGKl0lg5AIp/PfWnYmS+IBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A4AgHavAPj/vqvm3wEAADAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACsvwMAAGAeAAAAAAAAAAAAAAAAAAAA0AIoBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A7AtQV4AISiOHY+EVAtAAAAAElFTkSuQmCC",
            "base64",
          ),
        });
        await page.getByAltText("Selected picture preview").waitFor();
        assert.equal(uploads, 0);
        await page
          .getByRole("button", { name: "Cancel selection", exact: true })
          .click();
        assert.equal(uploads, 0);
        await file.setInputFiles({
          name: "test.png",
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAABC0lEQVR4nO3RAQ3DQAADsSczKEVRFKM1JINVGKl0lg5AIp/PfWnYmS+IBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A4AgHavAPj/vqvm3wEAADAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACsvwMAAGAeAAAAAAAAAAAAAAAAAAAA0AIoBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A7AtQV4AISiOHY+EVAtAAAAAElFTkSuQmCC",
            "base64",
          ),
        });
        page.once("dialog", (d) => d.dismiss());
        await page
          .getByRole("button", { name: "Save Picture", exact: true })
          .click();
        assert.equal(uploads, 0);
        await page.screenshot({
          path: path.join(out, `avatar-preview-${theme}-${width}.png`),
          fullPage: true,
        });
        page.once("dialog", (d) => d.accept());
        await page
          .getByRole("button", { name: "Save Picture", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Picture saved." })
          .waitFor();
        await page.getByAltText("Current profile picture").waitFor();
        await page
          .getByRole("button", { name: "Replace picture", exact: true })
          .waitFor();
        await page.waitForFunction(() => {
          const img = document.querySelector(
            'img[alt="Current profile picture"]',
          );
          return img && img.complete && img.naturalWidth > 0;
        });
        await page.screenshot({
          path: path.join(out, `avatar-saved-${theme}-${width}.png`),
          fullPage: true,
        });
        assert.equal(uploads, 1);
        await page.goto(origin + "/profile");
        await page.getByAltText("Your profile avatar").waitFor();
        await page.reload();
        await page.getByAltText("Your profile avatar").waitFor();
        await page.goto(origin + "/profile/edit");
        await page.getByAltText("Current profile picture").waitFor();
        page.once("dialog", (dialog) => dialog.dismiss());
        await page
          .getByRole("button", { name: "Remove picture", exact: true })
          .click();
        assert.equal(deletes, 0);
        page.once("dialog", (dialog) => dialog.accept());
        await page
          .getByRole("button", { name: "Remove picture", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "cleanup is still pending" })
          .waitFor();
        assert.equal(deletes, 1);
        await page.screenshot({
          path: path.join(out, `profile-workflow-${theme}-${width}.png`),
          fullPage: true,
        });
        results.push(
          `PASS profile save/error, avatar upload/cancel/delete/cleanup ${theme} ${width}`,
        );
        // No screenshots while the synthetic TOTP setup key or code is visible.
        await page.goto(origin + "/profile/security");
        await page
          .getByRole("button", { name: "Load authenticators", exact: true })
          .click();
        await page
          .getByText("No authenticator enrolled", { exact: true })
          .waitFor();
        await page
          .getByRole("button", { name: "Set up authenticator", exact: true })
          .click();
        await page
          .locator("code")
          .filter({ hasText: "SYNTHETIC-SETUP-ONLY" })
          .waitFor();
        await page.getByLabel("Six-digit code", { exact: true }).fill("000000");
        await page
          .getByRole("button", { name: "Verify authenticator", exact: true })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "Authenticator verification failed" })
          .waitFor();
        await page.getByLabel("Six-digit code", { exact: true }).fill("123456");
        await page
          .getByRole("button", { name: "Verify authenticator", exact: true })
          .click();
        await page
          .getByText("Current session: aal2", { exact: true })
          .waitFor();
        assert.equal(await page.locator("code").count(), 0);
        assert.equal(
          await page.getByLabel("Six-digit code", { exact: true }).inputValue(),
          "",
        );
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
        await page.screenshot({
          path: path.join(out, `mfa-workflow-${theme}-${width}.png`),
          fullPage: true,
        });
        results.push(
          `PASS MFA enroll/invalid verify/verify/remove/refreshed AAL ${theme} ${width}`,
        );
        // Deposit: review/cancel, unknown outcome, reload and original-key replay.
        await page.goto(origin + "/wallet");
        await page.getByPlaceholder("0.00").fill("1.01");
        await page
          .getByRole("button", { name: "Review deposit", exact: true })
          .click();
        await page.getByText(/Confirm deposit of/).waitFor();
        await page.getByRole("button", { name: "Back", exact: true }).click();
        assert.equal(cash.length, 0);
        await page
          .getByRole("button", { name: "Review deposit", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Confirm transaction", exact: true })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "Mock uncertain cash outcome" })
          .waitFor();
        await page.reload();
        await page
          .getByRole("button", { name: "Retry same request", exact: true })
          .waitFor();
        cashMode = "success";
        await page
          .getByRole("button", { name: "Retry same request", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Confirmed virtual deposit" })
          .waitFor();
        assert.equal(cash.length, 2);
        assert.equal(cash[0].idempotencyKey, cash[1].idempotencyKey);
        assert.equal(cash[0].amount, cash[1].amount);
        assert.equal(
          await page.evaluate(
            (id) => sessionStorage.getItem(`dse.wallet.pending.${id}`),
            user.id,
          ),
          null,
        );
        // Withdrawal: accelerate only browser time to exercise the unchanged 20-second timeout.
        await page
          .getByRole("button", { name: "Withdraw", exact: true })
          .click();
        await page.getByPlaceholder("0.00").fill("0.01");
        await page
          .getByRole("button", { name: "Review withdrawal", exact: true })
          .click();
        await page.getByText(/Confirm withdrawal of/).waitFor();
        await page.clock.install();
        cashMode = "hold";
        await page
          .getByRole("button", { name: "Confirm transaction", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Processing…", exact: true })
          .waitFor();
        for (let attempt = 0; !held && attempt < 100; attempt++)
          await new Promise((resolve) => setTimeout(resolve, 10));
        assert.ok(held);
        await page.clock.fastForward(21000);
        await page
          .getByRole("alert")
          .filter({ hasText: "Outcome unconfirmed. Retry this same request" })
          .waitFor();
        await held.route.abort();
        held.resolve();
        held = null;
        cashMode = "success";
        await page
          .getByRole("button", { name: "Retry same request", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "Confirmed virtual withdrawal" })
          .waitFor();
        assert.equal(cash.length, 4);
        assert.equal(cash[2].idempotencyKey, cash[3].idempotencyKey);
        assert.notEqual(cash[0].idempotencyKey, cash[2].idempotencyKey);
        for (const range of ["1W", "1M", "1Y"]) {
          await page
            .getByRole("group", { name: "History period" })
            .getByRole("button", { name: range, exact: true })
            .click();
          assert.equal(
            await page
              .getByRole("group", { name: "History period" })
              .getByRole("button", { name: range, exact: true })
              .getAttribute("aria-pressed"),
            "true",
          );
        }
        const points = page.locator(".ledger-point");
        assert.equal(await points.count(), 3);
        const selectedPanel = page.getByRole("region", {
          name: "Selected ledger transaction",
          exact: true,
        });
        assert.equal(await selectedPanel.count(), 0);
        assert.equal(
          await page.locator(".ledger-event-list").getAttribute("open"),
          null,
        );
        await page.screenshot({
          path: path.join(out, `chart-default-${theme}-${width}.png`),
          fullPage: true,
        });
        await points.last().hover();
        assert.equal(await page.getByRole("tooltip").count(), 0);
        assert.equal(await points.locator("title").count(), 0);
        assert.equal(await selectedPanel.count(), 0);
        await page.screenshot({
          path: path.join(out, `chart-hover-${theme}-${width}.png`),
          fullPage: true,
        });
        await points.first().focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(
          await points.nth(1).evaluate((el) => el === document.activeElement),
          true,
        );
        assert.equal(await selectedPanel.count(), 0);
        await page.keyboard.press("Enter");
        const panel = page.getByRole("region", {
          name: "Selected ledger transaction",
          exact: true,
        });
        await panel.waitFor();
        assert.match(await panel.innerText(), /0.01/);
        await page.keyboard.press("Escape");
        assert.equal(await panel.count(), 0);
        await points.nth(1).click();
        await panel.waitFor();
        const firstPinned = await panel.innerText();
        if (width === 390) await points.nth(1).tap();
        else await points.nth(1).click();
        assert.notEqual(await panel.innerText(), firstPinned);
        await page.getByText(/Browse all recorded transactions/).click();
        const entry = page.getByRole("button", {
          name: /^Select transaction 3,/,
        });
        if (width === 390) await entry.tap();
        else await entry.click();
        assert.equal(await panel.count(), 1);
        assert.equal(await page.locator(".ledger-event-details").count(), 1);
        assert.match(await panel.innerText(), /microsecond-reference/);
        assert.match(await panel.innerText(), /123456 UTC/);
        await page
          .locator(".ledger-plot-scroll")
          .evaluate((el) => (el.scrollLeft = 0));
        await page.screenshot({
          path: path.join(out, `chart-details-${theme}-${width}.png`),
          fullPage: true,
        });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page
          .getByRole("button", { name: "Close details", exact: true })
          .click();
        assert.equal(await panel.count(), 0);
        await page
          .getByRole("group", { name: "History period" })
          .getByRole("button", { name: "1W", exact: true })
          .click();
        assert.equal(await panel.count(), 0);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({
          path: path.join(out, `wallet-workflow-${theme}-${width}.png`),
          fullPage: true,
        });
        results.push(
          `PASS deposit/withdraw confirmation, unknown/reload replay, timeout same-key retry, graph ranges ${theme} ${width}`,
        );
        // Refresh-once succeeds; a fully expired session goes to the existing login route.
        expireOnce = true;
        await page.goto(origin + "/wallet");
        await page.getByPlaceholder("0.00").waitFor();
        assert.equal(refreshes, 1);
        expireAll = true;
        await page.goto(origin + "/profile/edit");
        await page.waitForURL(origin + "/login");
        await page.getByRole("heading", { name: "Welcome back", exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole("heading", { name: "Welcome back", exact: true })
            .count(),
          1,
        );
        results.push(
          `PASS token refresh and expired-session redirect ${theme} ${width}`,
        );
        assert.deepEqual(errors, []);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await context.close();
      }
    fs.writeFileSync(
      path.join(out, "mvc-workflow-results.txt"),
      results.join("\n") + "\n",
    );
    console.log(results.join("\n"));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

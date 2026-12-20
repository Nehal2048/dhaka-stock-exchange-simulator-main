/* eslint-disable @typescript-eslint/no-require-imports */
// Local UI only: all API data is synthetic, non-GET API calls and external origins are blocked.
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const origin = "http://127.0.0.1:3107",
  out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set DSE_SCREENSHOT_DIR");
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
      for (const width of [1440, 1024, 768, 390]) {
        const context = await browser.newContext({
          viewport: { width, height: width === 390 ? 844 : 900 },
          reducedMotion: "no-preference",
        });
        await context.addInitScript((theme) => {
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "mock-ui-only");
        }, theme);
        const page = await context.newPage(),
          errors = [];
        let blocked = 0;
        page.on("pageerror", (error) => errors.push(error.message));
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

          const r = route.request(),
            u = new URL(r.url());
          if (u.pathname.startsWith("/api/")) {
            if (r.method() === "OPTIONS")
              return route.fulfill({
                status: 204,
                headers: {
                  "Access-Control-Allow-Origin": "*",
                  "Access-Control-Allow-Headers": "*",
                },
              });
            if (r.method() !== "GET") {
              blocked++;
              return route.abort();
            }
            const data =
              ["/api/profile", "/api/auth/me"].includes(u.pathname)
                ? {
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
                    lastSignInAt: null,
                  }
                : u.pathname === "/api/wallet"
                  ? {
                      userId: "11111111-1111-4111-8111-111111111111",
                      ledgerBalance: "100000.00",
                      availableBalance: "100000.00",
                      reservedBalance: "0.00",
                      updatedAt: "2026-11-10T00:00:00Z",
                    }
                  : [];
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify(data),
            });
          }
          return u.origin === origin ? route.continue() : route.abort();
        });
        await page.goto(origin + "/wallet");
        await page.getByRole("heading", { name: "Virtual wallet", exact: true }).waitFor();
        await page.locator(".wallet-summary").waitFor();
        const nav = page.getByRole("navigation", { name: "Main navigation", exact: true });
        const logo = page.getByRole("link", { name: "DSE Simulator home" });
        const account = page.getByRole("button", { name: "Account menu" });
        assert.equal(await logo.getAttribute("href"), "/dashboard");
        const links = [
          ["Dashboard", "/dashboard"], ["Companies", "/companies"], ["Compare", "/compare"],
          ["Watchlist", "/watchlist"], ["News", "/news"], ["Funds", "/funds"],
          ["Portfolio", "/portfolio"], ["Competitions", "/competitions"],
          ["Leaderboard", "/leaderboard"], ["Wallet", "/wallet"], ["Profile", "/profile"],
        ];
        assert.equal(await nav.getByRole("link").count(), links.length);
        for (const [label, href] of links) {
          const link = nav.getByRole("link", { name: label, exact: true });
          assert.equal(await link.getAttribute("href"), href);
          const box = await link.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= width, `${label} fits at ${width}px`);
        }
        const navigationBox = await nav.boundingBox();
        const logoBox = await logo.boundingBox();
        const accountBox = await account.boundingBox();
        if (width >= 1280) {
          assert.ok(navigationBox.x >= logoBox.x + logoBox.width);
          assert.ok(navigationBox.x + navigationBox.width <= accountBox.x);
        } else {
          assert.ok(navigationBox.y >= Math.max(logoBox.y + logoBox.height, accountBox.y + accountBox.height));
        }
        function active(href) {
          return nav.locator(`a[href="${href}"][aria-current="page"]`);
        }
        await active("/wallet").waitFor();
        await nav.getByRole("link", { name: "Leaderboard" }).focus();
        await page.keyboard.press("Tab");
        const wallet = nav.getByRole("link", { name: "Wallet", exact: true });
        assert.ok(await wallet.evaluate(el => el === document.activeElement && el.matches(":focus-visible")));
        assert.equal(await wallet.evaluate(el => getComputedStyle(el).outlineWidth), "2px");
        assert.ok(await wallet.evaluate(el => parseFloat(getComputedStyle(el).transitionDuration) > 0));
        await page.screenshot({ path: path.join(out, `header-focus-${theme}-${width}.png`) });
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.ok(await wallet.evaluate(el => parseFloat(getComputedStyle(el).transitionDuration) === 0));
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
        await page.waitForURL(origin + "/profile");
        await active("/profile").waitFor();
        const contrast = await nav.getByRole("link").evaluateAll(elements => {
          const ctx = new OffscreenCanvas(1, 1).getContext("2d");
          function luminance(color) {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(channel => {
              const value = channel / 255;
              return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
          }
          const header = getComputedStyle(elements[0].closest("header")).backgroundColor;
          return elements.map(node => {
            const css = getComputedStyle(node);
            const fg = luminance(css.color);
            const bg = luminance(css.backgroundColor === "rgba(0, 0, 0, 0)" ? header : css.backgroundColor);
            return { label: node.textContent, ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) };
          });
        });
        for (const check of contrast)
          assert.ok(check.ratio >= 4.5, `${theme} ${check.label} contrast ${check.ratio}`);
        for (const [destination, parent] of [
          ["/wallet/history", "/wallet"], ["/profile/edit", "/profile"], ["/profile/security", "/profile"],
        ]) {
          await page.goto(origin + destination);
          await active(parent).waitFor();
          assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
        }
        await account.focus();
        await page.keyboard.press("Enter");
        await page.getByText("UI Test Account", { exact: true }).waitFor();
        assert.equal(await account.getAttribute("aria-expanded"), "true");
        assert.ok(await page.getByRole("radiogroup", { name: "Color theme" }).isVisible());
        assert.ok(await page.getByRole("button", { name: "Log out", exact: true }).isVisible());
        assert.equal(await page.getByRole("link", { name: "Admin Dashboard" }).count(), 0);
        await page.keyboard.press("Escape");
        assert.equal(await account.getAttribute("aria-expanded"), "false");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await nav.screenshot({ path: path.join(out, `header-${theme}-${width}.png`) });
        assert.equal(blocked, 0);
        assert.deepEqual(errors, []);
        results.push(
          `PASS shared header navigation, active routes, layout, keyboard, contrast, reduced motion and account menu ${theme} ${width}`,
        );
        await context.close();
      }
    fs.writeFileSync(
      path.join(out, "sidebar-results.txt"),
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

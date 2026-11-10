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
              u.pathname === "/api/profile"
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
        await page
          .getByRole("heading", {
            name: "Your capital, accounted for.",
            exact: true,
          })
          .waitFor();
        await page.locator(".wallet-summary").waitFor();
        const desktop = width >= 1100;
        assert.equal(
          await page.locator(".account-sidebar").isVisible(),
          desktop,
        );
        assert.equal(
          await page.locator(".account-navigation").isVisible(),
          !desktop,
        );
        const nav = page.getByRole("navigation", {
          name: desktop ? "Workspace" : "Account",
          exact: true,
        });
        for (const [label, href] of [
          ["Overview", "/profile"],
          ["Virtual wallet", "/wallet"],
          ["Edit profile", "/profile/edit"],
          ["Security & MFA", "/profile/security"],
        ]) {
          await nav.getByRole("link", { name: label, exact: true }).click();
          await page.waitForURL(origin + href);
          assert.equal(
            await nav
              .getByRole("link", { name: label, exact: true })
              .getAttribute("aria-current"),
            "page",
          );
          assert.equal(await nav.locator('[aria-current="page"]').count(), 1);
        }
        await page.goto(origin + "/wallet/history");
        await page
          .getByRole("heading", { name: "Cash history", exact: true })
          .waitFor();
        assert.equal(
          await nav
            .getByRole("link", { name: "Virtual wallet", exact: true })
            .getAttribute("aria-current"),
          "page",
        );
        await page.goto(origin + "/wallet");
        await page.locator(".wallet-summary").waitFor();
        await page.waitForTimeout(240);
        if (desktop) {
          const palette = await page
            .locator(".account-sidebar")
            .evaluate((el) => {
              const s = getComputedStyle(el),
                active = getComputedStyle(
                  el.querySelector('[aria-current="page"]'),
                );
              return {
                background: s.backgroundColor,
                text: s.color,
                activeBackground: active.backgroundColor,
                activeBorder: active.borderTopColor,
                activeText: active.color,
              };
            });
          assert.deepEqual(
            palette,
            theme === "light"
              ? {
                  background: "rgb(228, 233, 223)",
                  text: "rgb(32, 54, 44)",
                  activeBackground: "rgb(206, 218, 205)",
                  activeBorder: "rgb(114, 146, 125)",
                  activeText: "rgb(27, 70, 50)",
                }
              : {
                  background: "rgb(28, 52, 43)",
                  text: "rgb(244, 240, 231)",
                  activeBackground: "rgb(48, 76, 61)",
                  activeBorder: "rgb(166, 140, 89)",
                  activeText: "rgb(244, 240, 231)",
                },
          );
          const contrast = await page
            .locator(".account-sidebar")
            .evaluate((el) => {
              function rgb(color) {
                const canvas = new OffscreenCanvas(1, 1),
                  ctx = canvas.getContext("2d");
                ctx.fillStyle = color;
                ctx.fillRect(0, 0, 1, 1);
                return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
              }
              function lum(color) {
                return rgb(color)
                  .map((c) => {
                    c /= 255;
                    return c <= 0.04045
                      ? c / 12.92
                      : ((c + 0.055) / 1.055) ** 2.4;
                  })
                  .reduce(
                    (sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i],
                    0,
                  );
              }
              function ratio(a, b) {
                const x = lum(a),
                  y = lum(b);
                return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
              }
              const bg = getComputedStyle(el).backgroundColor;
              return [
                ".desk-brand span",
                ".desk-brand small",
                ".sidebar-caption",
                "nav a:not([aria-current])",
                "nav a[aria-current]",
                ".sidebar-note strong",
                ".sidebar-note p",
              ].map((selector) => {
                const node = el.querySelector(selector),
                  s = getComputedStyle(node);
                const background = selector.startsWith(".sidebar-note")
                  ? getComputedStyle(el.querySelector(".sidebar-note"))
                      .backgroundColor
                  : selector === "nav a[aria-current]"
                    ? s.backgroundColor
                    : bg;
                return { selector, ratio: ratio(s.color, background) };
              });
            });
          for (const check of contrast)
            assert.ok(
              check.ratio >= 4.5,
              `${theme} ${check.selector} contrast ${check.ratio}`,
            );
          results.push(
            `PASS ${theme} text AA: minimum ${Math.min(...contrast.map((x) => x.ratio)).toFixed(2)}:1`,
          );
          const link = nav.getByRole("link", { name: "Overview", exact: true });
          assert.ok(
            (
              await link.evaluate(
                (el) => getComputedStyle(el).transitionDuration,
              )
            ).includes("0.18s"),
          );
          await page.keyboard.press("Tab");
          await link.focus();
          assert.equal(
            await link.evaluate((el) => el.matches(":focus-visible")),
            true,
          );
          assert.equal(
            await link.evaluate((el) => getComputedStyle(el).outlineWidth),
            "2px",
          );
          await page.screenshot({
            path: path.join(out, `sidebar-focus-${theme}.png`),
            fullPage: false,
          });
          await link.blur();
          await page.emulateMedia({ reducedMotion: "reduce" });
          assert.equal(
            await link.evaluate(
              (el) => getComputedStyle(el).transitionDuration,
            ),
            "0s",
          );
          await page.emulateMedia({ reducedMotion: "no-preference" });
        }
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.mouse.move(width - 10, 10);
        await page.waitForTimeout(220);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({
          path: path.join(out, `sidebar-${theme}-${width}.png`),
          fullPage: false,
        });
        if (desktop)
          await page
            .locator(".account-sidebar")
            .screenshot({ path: path.join(out, `sidebar-crop-${theme}.png`) });
        assert.equal(blocked, 0);
        assert.deepEqual(errors, []);
        results.push(
          `PASS navigation, active routes, layout ${theme} ${width}`,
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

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
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAIAAABMXPacAAABC0lEQVR4nO3RAQ3DQAADsSczKEVRFKM1JINVGKl0lg5AIp/PfWnYmS+IBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A4AgHavAPj/vqvm3wEAADAPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACsvwMAAGAeAAAAAAAAAAAAAAAAAAAA0AIoBwBAOwAA2gEA0A4AgHYAALQDAKAdAADtAABoBwBAOwAA2gEA0A7AtQV4AISiOHY+EVAtAAAAAElFTkSuQmCC",
  "base64",
);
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
          reducedMotion: "reduce",
          hasTouch: width === 390,
        });
        await context.addInitScript((theme) => {
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", "synthetic");
          localStorage.setItem("dse.refreshToken", "synthetic");
        }, theme);
        const page = await context.newPage();
        await page.clock.install();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        let reads = 0,
          broken = false,
          mutations = 0;
        await page.route("**/*", async (route) => {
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
          if (url.pathname === "/avatar-fixture.png")
            return route.fulfill({
              contentType: "image/png",
              body: broken ? Buffer.from("broken synthetic image") : png,
            });
          if (url.pathname.startsWith("/api/")) {
            if (req.method() !== "GET") {
              mutations++;
              return route.abort();
            }
            const body =
              url.pathname === "/api/profile"
                ? {
                    id: "11111111-1111-4111-8111-111111111111",
                    name: "Avatar Review",
                    firstName: "Avatar",
                    lastName: "Review",
                    email: "review@example.invalid",
                    phone: null,
                    location: "Dhaka",
                    role: "user",
                    aal: "aal1",
                    emailVerified: true,
                    avatarUrl: origin + "/avatar-fixture.png?v=" + ++reads,
                  }
                : [];
            return route.fulfill({
              contentType: "application/json",
              headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify(body),
            });
          }
          if (url.origin !== origin) return route.abort();
          return route.continue();
        });
        for (const route of ["/profile/edit", "/profile"]) {
          await page.goto(origin + route);
          const image = page.getByAltText(
            route.endsWith("edit")
              ? "Current profile picture"
              : "Your profile avatar",
          );
          await image.waitFor();
          await page.waitForFunction(() =>
            [...document.images].some(
              (img) => img.complete && img.naturalWidth > 0,
            ),
          );
          assert.equal(
            await page
              .getByRole("button", {
                name: "Refresh picture link",
                exact: true,
              })
              .count(),
            0,
          );
          const before = reads;
          await page.clock.fastForward(240001);
          await page.waitForFunction(
            (v) => document.querySelector('img[src*="v=' + v + '"]'),
            before + 1,
          );
          assert.equal(reads, before + 1);
          await page.waitForFunction(() =>
            [...document.images].some(
              (img) => img.complete && img.naturalWidth > 0,
            ),
          );
          broken = true;
          const recoveryStart = reads;
          await image.evaluate((img) => img.dispatchEvent(new Event("error")));
          await page
            .getByRole("button", { name: "Retry Picture", exact: true })
            .waitFor();
          assert.equal(reads, recoveryStart + 1);
          await page.clock.fastForward(600000);
          assert.equal(reads, recoveryStart + 1);
          broken = false;
          await page
            .getByRole("button", { name: "Retry Picture", exact: true })
            .click();
          await image.waitFor();
          await page.waitForFunction(() =>
            [...document.images].some(
              (img) => img.complete && img.naturalWidth > 0,
            ),
          );
          assert.equal(
            await page
              .getByRole("button", { name: "Retry Picture", exact: true })
              .count(),
            0,
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          await page.screenshot({
            path: path.join(
              out,
              `avatar-renewed-${route.endsWith("edit") ? "edit" : "overview"}-${theme}-${width}.png`,
            ),
            fullPage: true,
          });
          console.log(
            `PASS private avatar ${route} expiry, bounded recovery, retry ${theme} ${width}`,
          );
        }
        assert.equal(mutations, 0);
        assert.deepEqual(errors, []);
        await context.close();
      }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

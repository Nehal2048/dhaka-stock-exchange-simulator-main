/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require(
    process.env.DSE_PLAYWRIGHT_PATH ||
      "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
  ),
  assert = require("node:assert/strict"),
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
      for (const width of [1440, 390])
        for (const mode of ["confirmed", "offline", "error", "timeout"]) {
          const context = await browser.newContext({
            viewport: { width, height: 900 },
            reducedMotion: "reduce",
          });
          await context.addInitScript((theme) => {
            if (!sessionStorage.getItem("logout-fixture-initialized")) {
              sessionStorage.setItem("logout-fixture-initialized", "yes");
              localStorage.setItem("dse.theme", theme);
              localStorage.setItem("dse.accessToken", "synthetic-access");
              localStorage.setItem("dse.refreshToken", "synthetic-refresh");
            }
          }, theme);
          const page = await context.newPage();
          if (mode === "timeout") await page.clock.install();
          let posts = 0,
            held = null;
          const errors = [];
          page.on("pageerror", (e) => errors.push(e.message));
          await page.route("**/*", async (route) => {
            const req = route.request(),
              url = new URL(req.url());
            if (url.origin === origin) return route.continue();
            if (url.pathname.startsWith("/api/")) {
              const json = (body, status = 200) =>
                route.fulfill({
                  status,
                  contentType: "application/json",
                  headers: { "Access-Control-Allow-Origin": "*" },
                  body: JSON.stringify(body),
                });
              if (req.method() === "OPTIONS")
                return route.fulfill({
                  status: 204,
                  headers: {
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Headers": "*",
                    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
                  },
                });
              if (url.pathname === "/api/alerts/unread") return json({ count: 0 });
              if (["/api/profile", "/api/auth/me"].includes(url.pathname))
                return json({
                  id: "11111111-1111-4111-8111-111111111111",
                  name: "Logout Review",
                  firstName: "Logout",
                  lastName: "Review",
                  email: "review@example.invalid",
                  phone: null,
                  location: "Dhaka",
                  role: "user",
                  aal: "aal1",
                  avatarUrl: null,
                  emailVerified: true,
                });
              if (url.pathname === "/api/auth/logout") {
                assert.equal(req.method(), "POST");
                assert.equal(
                  req.headers().authorization,
                  "Bearer synthetic-access",
                );
                posts++;
                if (mode === "offline") return route.abort();
                if (mode === "error")
                  return json({ message: "Revocation unavailable" }, 503);
                if (mode === "timeout")
                  return new Promise((resolve) => (held = { route, resolve }));
                return json(
                  {
                    message:
                      "Session revoked. Existing access tokens expire at their configured expiry.",
                  },
                  201,
                );
              }
              throw new Error(`Unexpected API route in isolated logout test: ${req.method()} ${url.pathname}`);
            }
            if (url.origin !== origin) return route.abort();
            return route.continue();
          });
          await page.goto(origin + "/profile/edit");
          await page
            .getByRole("button", { name: "Save profile", exact: true })
            .waitFor();
          await page.getByRole("button", { name: "Account menu" }).click();
          await page
            .getByRole("button", { name: "Log out", exact: true })
            .click();
          await page.waitForURL(origin + "/");
          await page.getByRole("link", { name: "Log in to browse", exact: true }).click();
          if (mode === "timeout") {
            for (let i = 0; !held && i < 100; i++)
              await new Promise((r) => setTimeout(r, 10));
            assert.ok(held);
            await page.getByText(/Confirming server sign-out/).waitFor();
            await page.clock.fastForward(8001);
          }
          await page
            .getByText(
              mode === "confirmed"
                ? /Server session revocation confirmed/
                : /Server sign-out could not be confirmed/,
            )
            .waitFor();
          assert.equal(posts, 1);
          assert.equal(
            await page.evaluate(() => localStorage.getItem("dse.accessToken")),
            null,
          );
          assert.equal(
            await page.evaluate(() => localStorage.getItem("dse.refreshToken")),
            null,
          );
          assert.deepEqual(errors, []);
          await page.screenshot({
            path: path.join(out, `logout-${mode}-${theme}-${width}.png`),
            fullPage: true,
          });
          if (held) {
            await held.route.abort();
            held.resolve();
          }
          await context.close();
          console.log(
            `PASS logout POST/credential clear/${mode} notice ${theme} ${width}`,
          );
        }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

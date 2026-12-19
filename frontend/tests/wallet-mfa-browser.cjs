/* eslint-disable @typescript-eslint/no-require-imports */
require("../../backend/node_modules/reflect-metadata");
const { chromium } = require(
  process.env.DSE_PLAYWRIGHT_PATH ||
    "C:/Users/User/AppData/Local/ms-playwright-go/1.57.0/package",
);
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { NestFactory } = require("../../backend/node_modules/@nestjs/core"),
  {
    ValidationPipe,
    UnauthorizedException,
  } = require("../../backend/node_modules/@nestjs/common");
const config = require("../../backend/dist/config"),
  { AppModule } = require("../../backend/dist/app.module"),
  { UserModel } = require("../../backend/dist/models/user.model"),
  { WalletModel } = require("../../backend/dist/models/wallet.model"),
  { TradeModel } = require("../../backend/dist/models/trade.model");
const origin = "http://127.0.0.1:3107",
  out = process.env.DSE_SCREENSHOT_DIR;
if (!out) throw new Error("Set private screenshot directory");
fs.mkdirSync(out, { recursive: true });
const id = "11111111-1111-4111-8111-111111111111",
  factorId = "22222222-2222-4222-8222-222222222222";
const userFor = (token) => ({
  id,
  name: "Security Review",
  firstName: "Security",
  lastName: "Review",
  email: "review@example.invalid",
  phone: null,
  location: "Dhaka",
  avatarUrl: null,
  emailVerified: true,
  updatedAt: null,
  lastSignInAt: null,
  role: token === "admin" ? "admin" : "user",
  aal: token === "elevated" ? "aal2" : "aal1",
});
const factorsFor = (token) =>
  token === "optional" || token === "admin"
    ? []
    : [
        {
          id: factorId,
          factor_type: "totp",
          status: "verified",
          friendly_name: "Microsoft Authenticator",
        },
      ];
(async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.enableCors({ origin: true });
  const model = app.get(UserModel),
    wallet = app.get(WalletModel);
  let challenges = 0,
    reads = 0,
    mutations = 0,
    logouts = 0;
  let tradeReads = 0;
  app.get(TradeModel).findTrades = async (owner) => {
    assert.equal(owner, id);
    tradeReads++;
    return [];
  };
  model.resolveIdentity = async (token) =>
    token === "expired" ? null : userFor(token);
  model.findByToken = model.resolveIdentity;
  model.logIn = async () => ({
    accessToken: "password",
    refreshToken: "fresh-refresh",
  });
  model.logout = async (token) => {
    assert.equal(token, "elevated");
    logouts++;
  };
  model.refresh = async () => {
    throw new UnauthorizedException("Log in again");
  };
  model.session = async (access, refresh) => {
    assert.ok(["password", "elevated"].includes(access));
    assert.ok(refresh);
    return {
      auth: {
        mfa: {
          challengeAndVerify: async (args) => {
            challenges++;
            await new Promise((resolve) => setTimeout(resolve, 80));
            if (args.factorId !== factorId || args.code !== "123456")
              return { data: null, error: { message: "Invalid challenge" } };
            return {
              data: {
                access_token: "elevated",
                refresh_token: "elevated-refresh",
              },
              error: null,
            };
          },
        },
      },
    };
  };
  config.supabase = () => ({
    auth: {
      getUser: async (token) => ({
        data: { user: { id, factors: factorsFor(token) } },
        error: null,
      }),
      getClaims: async (token) => ({
        data: {
          claims: { sub: id, aal: token === "elevated" ? "aal2" : "aal1" },
        },
        error: null,
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: async (token) => ({
          data: {
            currentLevel: token === "elevated" ? "aal2" : "aal1",
            nextLevel: factorsFor(token).length ? "aal2" : "aal1",
          },
          error: null,
        }),
      },
    },
  });
  wallet.getWallet = async (owner) => {
    reads++;
    assert.equal(owner, id);
    return {
      userId: id,
      ledgerBalance: "1000000.01",
      availableBalance: "1000000.01",
      reservedBalance: "0.00",
      updatedAt: new Date().toISOString(),
    };
  };
  wallet.getCashHistory = async (owner) => {
    reads++;
    assert.equal(owner, id);
    return [
      {
        id: "9",
        referenceId: "synthetic-start",
        amount: "1000000.00",
        type: "initial_capital",
        balanceAfter: "1000000.00",
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: "10",
        referenceId: "synthetic-one-paisa",
        amount: "0.01",
        type: "deposit",
        balanceAfter: "1000000.01",
        createdAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ];
  };
  wallet.deposit = wallet.withdraw = async () => {
    mutations++;
    throw new Error("Mutation forbidden in browser security test");
  };
  await app.listen(0, "127.0.0.1");
  const api = "http://127.0.0.1:" + app.getHttpServer().address().port;
  const tradeHistory = (token) =>
    fetch(api + "/api/trades", { headers: { Authorization: "Bearer " + token } });
  assert.equal((await tradeHistory("password")).status, 403);
  assert.equal(tradeReads, 0);
  assert.equal((await tradeHistory("elevated")).status, 200);
  assert.equal(tradeReads, 1);
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:/Users/User/AppData/Local/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  async function contextFor(theme, width, initial = "password") {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      hasTouch: width === 390,
    });
    await context.addInitScript(
      ({ theme, initial }) => {
        if (!localStorage.getItem("initialized")) {
          localStorage.setItem("initialized", "1");
          localStorage.setItem("dse.theme", theme);
          localStorage.setItem("dse.accessToken", initial);
          localStorage.setItem("dse.refreshToken", "fresh-refresh");
        }
      },
      { theme, initial },
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin === origin) return route.continue();
      if (url.pathname.startsWith("/api/")) {
        if (url.pathname === "/api/alerts/unread")
          return route.fulfill({ json: { count: 0 }, headers: { "Access-Control-Allow-Origin": "*" } });
        // Dashboard widgets are outside this wallet security fixture.
        if (
          req.method() === "GET" &&
          ["/api/portfolio", "/api/watchlist", "/api/market", "/api/market/summary", "/api/market/gainers", "/api/market/losers"].includes(url.pathname)
        )
          return route.fulfill({
            status: 503,
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify({ message: "Dashboard widget unavailable in wallet fixture" }),
          });
        if (url.pathname === "/api/companies")
          return route.fulfill({
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: "[]",
          });
        assert.ok(
          [
            "/api/profile",
            "/api/profile/security",
            "/api/auth/login",
            "/api/auth/me",
            "/api/auth/logout",
            "/api/auth/refresh",
          ].includes(url.pathname) ||
            url.pathname.startsWith("/api/wallet") ||
            (url.pathname === "/api/trades" && ["GET", "OPTIONS"].includes(req.method())),
          `Unexpected fixture request: ${req.method()} ${url.pathname}`,
        );
        const response = await route.fetch({
          url: api + url.pathname + url.search,
        });
        return route.fulfill({
          response,
          headers: {
            ...response.headers(),
            "access-control-allow-origin": "*",
          },
        });
      }
      if (url.origin !== origin) return route.abort();
      return route.continue();
    });
    return { context, page, errors };
  }
  try {
    for (const theme of ["light", "dark"])
      for (const width of [1440, 390]) {
        const { context, page, errors } = await contextFor(theme, width);
        const beforeReads = reads;
        await page.goto(origin + "/wallet");
        await page.getByLabel("Authenticator code", { exact: true }).waitFor();
        assert.equal(reads, beforeReads);
        assert.equal(
          await page
            .getByText("Available buying power", { exact: true })
            .count(),
          0,
        );
        for (const suffix of ["", "/history", "/deposit", "/withdraw"]) {
          const options = { headers: { Authorization: "Bearer password" } };
          const response =
            suffix === "/deposit" || suffix === "/withdraw"
              ? await context.request.post(api + "/api/wallet" + suffix, {
                  ...options,
                  data: {
                    amount: "0.01",
                    idempotencyKey: "browser-key",
                    userId: "victim",
                    aal: "aal2",
                    factorId,
                  },
                })
              : await context.request.get(
                  api + "/api/wallet" + suffix,
                  options,
                );
          assert.equal(response.status(), 403);
        }
        assert.equal(mutations, 0);
        await page.screenshot({
          path: path.join(out, `wallet-mfa-${theme}-${width}.png`),
          fullPage: true,
        });
        await page
          .getByLabel("Authenticator code", { exact: true })
          .fill("000000");
        await page
          .getByRole("button", { name: "Verify and open wallet", exact: true })
          .click();
        await page
          .getByRole("alert")
          .filter({ hasText: "Authenticator verification failed" })
          .waitFor();
        assert.equal(reads, beforeReads);
        const beforeChallenge = challenges;
        await page
          .getByLabel("Authenticator code", { exact: true })
          .fill("123456");
        await page.locator("form").evaluate((form) => {
          form.requestSubmit();
          form.requestSubmit();
        });
        await page
          .getByText("Available buying power", { exact: true })
          .waitFor();
        assert.equal(challenges, beforeChallenge + 1);
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.accessToken")),
          "elevated",
        );
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.refreshToken")),
          "elevated-refresh",
        );
        await page.goto(origin + "/wallet/history");
        await page
          .getByRole("heading", { name: "Cash activity", exact: true })
          .waitFor();
        assert.equal(
          await page.getByLabel("Authenticator code", { exact: true }).count(),
          0,
        );
        await page.goto(origin + "/wallet");
        await page
          .getByText("Available buying power", { exact: true })
          .waitFor();
        assert.equal(challenges, beforeChallenge + 1);
        await page.screenshot({
          path: path.join(out, `wallet-unlocked-${theme}-${width}.png`),
          fullPage: true,
        });
        const previousLogouts = logouts;
        await page.getByRole("button", { name: "Account menu" }).click();
        await page
          .getByRole("button", { name: "Log out", exact: true })
          .click();
        await page.waitForURL(origin + "/");
        await page.getByRole("link", { name: "Log in to browse", exact: true }).click();
        await page.getByText(/Server session revocation confirmed/).waitFor();
        assert.equal(logouts, previousLogouts + 1);
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.accessToken")),
          null,
        );
        assert.equal(
          await page.evaluate(() => localStorage.getItem("dse.refreshToken")),
          null,
        );
        await page.screenshot({
          path: path.join(out, `logout-confirmed-${theme}-${width}.png`),
          fullPage: true,
        });
        await page
          .getByLabel("Email", { exact: true })
          .fill("review@example.invalid");
        await page
          .getByLabel("Password", { exact: true })
          .fill("synthetic-password");
        await page.getByRole("button", { name: "Log in", exact: true }).click();
        await page.waitForURL(origin + "/dashboard");
        await page.goto(origin + "/wallet");
        await page.getByLabel("Authenticator code", { exact: true }).waitFor();
        assert.equal(
          await page
            .getByText("Available buying power", { exact: true })
            .count(),
          0,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        assert.deepEqual(errors, []);
        await context.close();
        const optional = await contextFor(theme, width, "optional");
        await optional.page.goto(origin + "/wallet");
        await optional.page
          .getByText("Available buying power", { exact: true })
          .waitFor();
        assert.equal(
          await optional.page
            .getByLabel("Authenticator code", { exact: true })
            .count(),
          0,
        );
        await optional.context.close();
        console.log(
          `PASS wallet MFA: AAL1 deny, invalid/valid code, repeated submit, AAL2 navigation, logout/login, optional policy, direct API ${theme} ${width}`,
        );
      }
    const expired = await contextFor("light", 390, "expired");
    await expired.page.goto(origin + "/wallet");
    await expired.page.waitForURL(origin + "/login");
    await expired.context.close();
    const admin = await contextFor("dark", 390, "admin");
    await admin.page.goto(origin + "/wallet");
    await admin.page
      .getByRole("link", { name: "Open Security & MFA", exact: true })
      .waitFor();
    assert.equal(
      await admin.page
        .getByText("Available buying power", { exact: true })
        .count(),
      0,
    );
    await admin.context.close();
    assert.equal(mutations, 0);
    console.log(
      "PASS expired session/refresh failure and missing-factor administrator policy",
    );
  } finally {
    await browser.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

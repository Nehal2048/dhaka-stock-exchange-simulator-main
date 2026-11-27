# DSE Simulator: Backend

A small NestJS API using Supabase for the database and for login (Supabase Auth). Node 20.11+.

## Structure (MVC)

```
src/
  main.ts                    starts the server on port 4000, all routes under /api
  app.module.ts              lists the controllers and models
  config.ts                  Supabase connection + FRONTEND_URL
  auth.guard.ts              requires a valid login token
  wallet-mfa.guard.ts        requires a verified authenticator for wallet/trading (if enrolled)
  roles.guard.ts             requires the admin role
  models/                    M: data + business rules, one *.model.ts per model
    user.model.ts              accounts: sign up, log in, profile, MFA, avatar
    user/                      parts of the User model (auth, mfa, profile, avatar, validation)
    wallet.model.ts            virtual cash: balance, deposit, withdraw, history
    company.model.ts           company information: directory, one company, details page
    quote.model.ts             price data: one trading day's quote, price history, 52-week range
    trade.model.ts             buy/sell orders and holdings
  controllers/               C: the API routes, one per feature
    auth.controller.ts         /api/auth/...
    profile.controller.ts      /api/profile/...
    wallet.controller.ts       /api/wallet/...
    companies.controller.ts    /api/companies
    company-details.controller.ts  /api/companies/:symbol/...
    trade.controller.ts        /api/trades/...
proposals/owner-review/      SQL changes for Supabase (numbered up / down / verify files)
tests/                       node --test tests/<file>.test.cjs (after npm run build)
```

Controllers only read the request, call a model and return its result. All database
access and rules live in the models. There is no separate services layer.

The **View** is the Next.js app in `../frontend`. Model files are named after the classes in
`../docs/UML.mmd`; [`../SPRINTS.md`](../SPRINTS.md) lists which files implement each feature.

`src/` is the TypeScript you edit. `dist/` is the JavaScript that `npm run build` generates from it. Don't edit `dist/`.

## Setup

1. Supabase SQL editor: run `database/02_profiles.sql` (and optionally `03_seed_companies.sql` for sample companies).
2. Supabase dashboard → **Authentication → URL Configuration**: set Site URL to `http://localhost:3000` and add `http://localhost:3000/login` and `http://localhost:3000/reset-password` to Redirect URLs.
3. Copy `.env.example` to `.env` and fill in `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
4. `npm install`, then `npm run start:dev`.

## Routes

| Method | Path                        | Body                               | Needs login |
| ------ | --------------------------- | ---------------------------------- | ----------- |
| POST   | `/api/auth/signup`          | `{ name, email, phone, password }` | no          |
| POST   | `/api/auth/login`           | `{ email, password }`              | no          |
| POST   | `/api/auth/forgot-password` | `{ email }`                        | no          |
| POST   | `/api/auth/reset-password`  | `{ accessToken, password }`        | no          |
| GET    | `/api/auth/me`              | none                               | yes         |
| GET    | `/api/companies`            | none                               | yes         |

"Needs login" means sending the header `Authorization: Bearer <accessToken>`, using the token from signup or login.

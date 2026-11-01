# DSE Simulator: Backend

A small NestJS API using Supabase for the database and for login (Supabase Auth). Node 20.11+.

## Structure (MVC)

```
src/
  main.ts                    starts the server on port 4000, all routes under /api
  app.module.ts              lists the controllers and models
  config.ts                  Supabase connection + FRONTEND_URL
  auth.guard.ts              blocks routes unless the request has a valid login token
  models/                    M: talk to Supabase
    user.model.ts              sign up, log in, password reset, look up the logged-in user
    company.model.ts           read the companies table
  controllers/               C: the API routes
    auth.controller.ts         /api/auth/...
    companies.controller.ts    /api/companies
```

The **View** is the Next.js app in `../frontend`.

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

# IndianLocalStore mobile app

Expo (React Native) app for shoppers and shop owners. It talks to the same Django API as the web
app and shares `@ils/shared` (money formatting, order statuses, design tokens) with it.

## Run it

```powershell
npm install            # once, from the repo root (this is an npm workspace)
npm run web --workspace mobile      # quick look in a browser at http://localhost:8081
npm run android --workspace mobile  # needs a development build, see below
```

Start the API first (`backend/`, port 8000). The app finds it at:

| Where it runs          | API address                                                                 |
| ---------------------- | --------------------------------------------------------------------------- |
| Android emulator       | `http://10.0.2.2:8000/api/v1` (default)                                     |
| iOS simulator, browser | `http://localhost:8000/api/v1` (default)                                    |
| A phone on your Wi-Fi  | set `EXPO_PUBLIC_API_URL` to `http://<this computer's address>:8000/api/v1` |

Copy `.env.example` to `.env.local` to change it.

The browser build is only for trying screens quickly. The refresh token is kept in the phone's
keystore (`expo-secure-store`); in the browser build it falls back to `localStorage`.

## Layout

```
src/app/          routes (Expo Router): (auth), (customer)/(tabs), (seller)/(tabs)
src/components/   shared UI built on React Native Paper
src/features/     feature code: api, schemas, types
src/lib/          api client, auth, token storage, config
src/theme/        Paper theme built from packages/shared tokens
```

Who sees what is decided in `src/app/_layout.tsx` with protected groups: signed-out people see
`(auth)`, shoppers `(customer)`, shop owners `(seller)`.

## Checks

```powershell
npm run typecheck --workspace mobile
npm test --workspace mobile
```

## Builds

`eas.json` has `development`, `preview` and `production` profiles. Use a development build, not
Expo Go, once native modules such as push notifications are added.

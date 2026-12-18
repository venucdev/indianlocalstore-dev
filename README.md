# IndianLocalStore

Hyper-local marketplace that connects neighbourhood shoppers with nearby shops.

| Folder             | What it is                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| `backend/`         | Django 5.2 + Django REST Framework API                                     |
| `web/`             | React 19 + React Router 8 (single-page mode) app for customers and sellers |
| `mobile/`          | Expo (React Native) app for shoppers and shop owners                       |
| `packages/shared/` | Design tokens, order statuses, formatting helpers shared by web and mobile |

## Prerequisites

- Node.js 24 or newer
- Python 3.12
- Git

## Run the web app

```powershell
npm install
npm run tokens        # regenerates the Material 3 colour tokens from the brand seed
npm run dev:web       # http://localhost:5173
```

Useful checks:

```powershell
npm run typecheck
npm test
npm run build --workspace web
```

## Demo data

With the backend set up, this fills the database with six shops around Koramangala (about 150
products, some on sale and a few running low), two shoppers and a shop owner for each shop:

```powershell
cd backend
python manage.py seed_demo
```

It only runs when `DEBUG` is on, and it is safe to run again: nothing that exists is changed. New
accounts get a random password, printed once when they are created and never saved anywhere else.
Note them down, or delete the account and run the command again to get a new one.

| Account                          | Role       |
| -------------------------------- | ---------- |
| `demo-admin@example.com`         | admin      |
| `demo-customer-1@example.com`    | shopper    |
| `demo-customer-2@example.com`    | shopper    |
| `demo-seller-1@example.com` to 6 | shop owner |

## Demo without real accounts

`mock-server/` holds stand-ins for Razorpay and Cloudinary (fake payment sheet, signed webhooks,
photo uploads, refunds). `scripts/startdemo.bat` (or `.sh`) starts it together with the backend and
the website, already connected to each other, so online payment and photo upload can be shown
without any keys. See [mock-server/README.md](mock-server/README.md).

## Demo app (no accounts needed)

`scripts/demoserver` starts a demo server (the mock server plus the backend in demo mode, with demo
shops open around the clock). `scripts/builddemoandroid` (and `builddemoios`) build an app called
**ILS Demo** that opens on "I'm a shopper" and "I run a shop": one tap signs in, with no sign-up and no
password. It installs beside the real app and talks to the demo server over Wi-Fi, or to a public
address you pass in. See [mock-server/README.md](mock-server/README.md#demo-app-on-phones).

`scripts/buildofflinedemoandroid` (and `buildofflinedemoios`) build **ILS Offline Demo**, which has the
server built in and needs no computer, Wi-Fi or internet. Demo code is never part of a normal build, and
`npm run checkdemo --workspace mobile` checks that. See
[mock-server/README.md](mock-server/README.md#offline-demo-app-no-server-at-all).

## Build scripts

Each script has a `.sh` (macOS, Linux, Git Bash) and a `.bat` (Windows) version in `scripts/`. They
install packages if needed, run the type check and tests, then build. Set `SKIP_CHECKS=1` to skip the
checks.

| Script                             | What it does                                           |
| ---------------------------------- | ------------------------------------------------------ |
| `scripts/buildweb.sh` / `.bat`     | Builds the website into `web/build/client`             |
| `scripts/buildandroid.sh` / `.bat` | Builds the Android app with Expo's build service (EAS) |
| `scripts/buildios.sh` / `.bat`     | Builds the iOS app with Expo's build service (EAS)     |
| `scripts/buildall.sh` / `.bat`     | Runs all three in turn                                 |

```powershell
scripts\buildweb.bat
scripts\buildandroid.bat            # an installable .apk (the "preview" profile)
scripts\buildandroid.bat production # an .aab for the Play Store
scripts\buildios.bat                # needs an Apple Developer account
```

The mobile builds run in Expo's cloud, so they work from any computer. The first time, sign in and
link the project:

```powershell
npx eas-cli login
cd mobile
npx eas-cli init
```

On macOS or Linux, `LOCAL=1 scripts/buildandroid.sh` builds on your own machine (needs the Android
SDK), and on macOS `LOCAL=1 scripts/buildios.sh` does the same for iOS (needs Xcode). Profiles are in
`mobile/eas.json`. Point preview and production builds at the hosted API by setting
`EXPO_PUBLIC_API_URL` in the profile's `env`.

## Run the backend

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
python manage.py migrate
python manage.py createcachetable
python manage.py createsuperuser      # optional, for /admin/
python manage.py runserver            # http://localhost:8000
```

Locally, emails (such as sign-up codes) are printed in the terminal running the server. The API docs
are at `http://localhost:8000/api/docs/`. On the live server only staff can open them: sign in at
`/admin/` first (set `API_DOCS_PUBLIC=True` to open them to everyone).

Backend checks:

```powershell
pytest                    # tests
ruff check .              # lint
ruff format --check .     # formatting
```

## Design system

The UI follows Material 3. Colour roles are generated from one seed colour in
`packages/shared/scripts/build-tokens.ts`; change the seed there, run `npm run tokens`, and commit
the regenerated files (`web/app/styles/tokens.css` and `packages/shared/tokens/tokens.json`).

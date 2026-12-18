# What I need from you

Everything below is something only you can do or decide: an account in your name, a key, a legal
document, a device, a business choice. Each item says what it is, why it's needed, how to get it,
and where to put it. Items are in the order they unblock work.

**About secrets.** Never paste a live key, password or token into a chat or a commit. Put it where
this file says (a local `.env` file, a hosting dashboard, or a GitHub secret). The local `.env`
files are already ignored by git. I only ever need to know that a key is in place, not its value.

**Time warnings.** Items marked ⏳ take days because someone else approves them. Start those first.

---

## 1. Start these today (they take days)

### ⏳ 1.1 Razorpay account and business activation

- **Why:** online payments (UPI and cards), refunds, and paying shops. Cash on delivery is the
  only payment today.
- **Do:**
  1. Sign up at razorpay.com with the business email.
  2. You can use **test mode** straight away (no approval). Take the **test** key id and secret
     from Dashboard → Account & Settings → API Keys.
  3. Start **Activation** in parallel: Razorpay asks for business type, PAN, bank account, address
     proof, and a website or app link. Approval can take several days.
  4. Ask Razorpay sales about **Route** (marketplace payouts that split money between us and each
     shop). This decides how shops get paid. See decision 6.1.
- **Where it goes** (never in git):
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` in `backend/.env` (local) and the Render dashboard.
  - `RAZORPAY_WEBHOOK_SECRET`: you choose a long random string, set it in Render, and type the same
    one into the Razorpay webhook screen (see section 4, step 1).
- **Already built, waiting only for the keys:** payment creation, signature checking, the webhook,
  automatic full refunds (shop rejects or cancels, nobody answers in time, or a customer pays after
  the order expired), and unpaid-order expiry after 15 minutes. All of it is tested against a fake
  Razorpay. With no keys, "Pay online" stays greyed out on the website and cash keeps working.
- **Not yet built, needs a decision from you first:** shop payouts (see 6.1).
- **Mobile app:** paying online opens Razorpay's normal web checkout inside the app (a web view),
  so no native Razorpay SDK is needed. It needs a build that includes `react-native-webview`
  (any new EAS build). The offline demo app has a pretend payment sheet instead: pick UPI, card or
  netbanking, then Pay or "Make this payment fail". Nothing is charged.

### ⏳ 1.2 Apple Developer Program (only if you want iOS)

- **Why:** an iPhone app can't be installed or published without it.
- **Do:** enrol at developer.apple.com/programs. About ₹8,000 a year. Approval takes 1–3 days for an
  individual, longer for a company (needs a D-U-N-S number).
- **Where it goes:** you sign in to it when `eas build --platform ios` asks. Nothing for me to store.
- **Also:** a real iPhone to test on (a Mac is _not_ needed, because the build runs in Expo's cloud).

### ⏳ 1.3 Google Play Console (to publish on Android)

- **Why:** to put the app on the Play Store. A test APK that you send to people does _not_ need it.
- **Do:** play.google.com/console, one-time $25. Identity verification can take a few days.
- **Needs from you:** developer name, contact email and phone, and (for a company) business details.

### ⏳ 1.4 Legal pages and business details

Razorpay activation and the Play Store both need these live on a public page. I can draft them
from a template, but **you must supply the facts and have them checked by someone qualified**:

- Registered business name and type (proprietorship, LLP, private limited), address, PAN, GSTIN if
  you have one.
- A support email address and phone number that someone reads.
- Your **refund and cancellation rules** (how long a customer has, who pays for what).
- Whether you hold customer data outside India (affects the privacy policy).
- Name of a grievance officer (required for Indian marketplaces).

---

## 2. Accounts to create (free tiers are enough to start)

Create each one with a **shared team email**, not a personal one, and turn on two-step sign-in.

| #    | Service                                    | Used for                                         | Cost                                | Time   |
| ---- | ------------------------------------------ | ------------------------------------------------ | ----------------------------------- | ------ |
| 2.1  | **Expo** (expo.dev)                        | building the Android and iOS apps, push messages | Free (limited builds a month)       | 5 min  |
| 2.2  | **Firebase** (console.firebase.google.com) | Android push messages (FCM)                      | Free                                | 15 min |
| 2.3  | **Supabase** (supabase.com)                | the production database                          | Free                                | 10 min |
| 2.4  | **Render** (render.com)                    | runs the backend                                 | Free (sleeps after 15 idle minutes) | 10 min |
| 2.5  | **Vercel** (vercel.com)                    | hosts the website                                | Free                                | 10 min |
| 2.6  | **Cloudinary** (cloudinary.com)            | product photos, shop logos, KYC documents        | Free                                | 10 min |
| 2.7  | **Brevo** (brevo.com)                      | email: sign-up codes, order emails               | Free (300 emails a day)             | 15 min |
| 2.8  | **Sentry** (sentry.io)                     | crash and error reports                          | Free                                | 10 min |
| 2.9  | **UptimeRobot** or similar                 | emails you when the API is down                  | Free                                | 5 min  |
| 2.10 | **GitHub** (already in use)                | builds, tests, the 15-minute cron job            | Free                                | done   |

### 2.1 Expo

- Run these once on your computer, in `code/mobile`:
  ```powershell
  npx eas-cli login
  npx eas-cli init
  ```
  `init` adds a project id to `app.config.ts`. Commit that change (or tell me and I will).
- In the Expo dashboard → Access tokens, create an **Access token** and turn on "Enhanced push
  security". Put it in `EXPO_ACCESS_TOKEN` on Render.
- **I do with it:** the build scripts (`scripts\buildandroid.bat`, `scripts\buildios.bat`) already
  work once you are logged in.

### 2.2 Firebase (Android push)

1. Create a project, add an **Android app** with the package name `in.indianlocalstore.app`.
2. Project settings → Service accounts → **Generate new private key** (a `.json` file).
3. Upload that key to Expo: `npx eas-cli credentials` → Android → Google Service Account →
   FCM V1. Do not commit the file.

- Without this, shops will not get "new order" alerts on their phone when the app is closed.

### 2.3 Supabase

1. New project, region **ap-south-1 (Mumbai)**. Save the database password in a password manager.
2. Settings → Database → Connection string → **Transaction pooler** (port 6543). Add
   `?sslmode=require` to the end.
3. That whole string is `DATABASE_URL` on Render.
4. Turn off the public Data API for the `public` schema (the deployment spec explains why).

### 2.4 Render

1. New → Web Service → connect the GitHub repo `venucdev/indianlocalstore-dev`, root directory
   `backend`, region Singapore, Free plan.
2. Build command `./build.sh`, start command
   `gunicorn config.wsgi:application --workers 2 --threads 4 --timeout 60 --access-logfile -`,
   health check `/api/health/`.
3. **Environment variables** to set (full list in section 3). Note the service address
   (`https://<name>.onrender.com`): I need it.

- I will add `build.sh`, the production settings and a Render blueprint file so this is mostly
  filling in values.

### 2.5 Vercel

1. Import the repo, root directory `web`.
2. I will add `web/vercel.json` (it forwards `/api` to Render). I need the **Render address** first.
3. Env vars: `VITE_SENTRY_DSN` and `VITE_RAZORPAY_KEY_ID` (public key only).

### 2.6 Cloudinary

- Dashboard → copy the **API environment variable**: `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`.
  This is `CLOUDINARY_URL` on Render and in `backend/.env`.
- **Already built, waiting only for the key:** signed uploads (the app asks the API for a one-use
  signature, then sends the photo straight to Cloudinary). Shop logos and banners are public.
  Shop documents (ID, shop proof) are stored privately and the admin opens them through a link
  that stops working after 5 minutes. Until the key exists the API answers "uploads aren't switched
  on yet".
- **Not built yet:** the photo picker screens in the apps, and product photos.

### 2.7 Brevo

1. Create the account, then **Senders** → add and verify the sending address.
2. SMTP & API → **API keys** → create one. This is `BREVO_API_KEY`.
3. `DEFAULT_FROM_EMAIL` is the verified sender, for example
   `IndianLocalStore <hello@yourdomain.in>`.

- Emails land in spam unless the sender is on **your own domain** with SPF and DKIM set. See the
  domain decision in 6.2.
- **Already built:** sign-up codes, an order receipt (once the shop has the order, or once it is
  paid), a refund notice, and an approval or rejection notice to shop owners. Customers can switch
  order emails off in their notification settings. Locally the emails print in the terminal.

### 2.8 Sentry

- Create three projects: `ils-backend` (Django), `ils-web` (React), `ils-mobile` (React Native).
  The phone app reports crashes only when its build was given `EXPO_PUBLIC_SENTRY_DSN`; the
  offline demo never does.
- Give me / set each project's **DSN** (it looks like `https://…@…ingest.sentry.io/…`):
  `SENTRY_DSN` on Render, `VITE_SENTRY_DSN` on Vercel, `EXPO_PUBLIC_SENTRY_DSN` in the EAS profile.

### 2.9 Uptime monitor

- Monitor `https://<render-address>/api/health/` every 5 minutes, alert to your email.

---

## 3. Environment variables, one table

Set these on **Render** (production). The same names go in `backend/.env` for local testing.

| Name                                      | What it is                                                                | Who provides it                                                               | Secret? |
| ----------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------- |
| `SECRET_KEY`                              | long random string for signing                                            | you generate (`python -c "import secrets; print(secrets.token_urlsafe(64))"`) | yes     |
| `DJANGO_SETTINGS_MODULE`                  | `config.settings.production`                                              | fixed                                                                         | no      |
| `PYTHON_VERSION`                          | `3.12.10`                                                                 | fixed                                                                         | no      |
| `DATABASE_URL`                            | Supabase pooler string (2.3)                                              | you                                                                           | yes     |
| `ALLOWED_HOSTS`                           | the Render host, e.g. `ils-api.onrender.com`                              | you                                                                           | no      |
| `CSRF_TRUSTED_ORIGINS`                    | your Vercel web address                                                   | you                                                                           | no      |
| `CORS_ALLOWED_ORIGINS`                    | your Vercel web address                                                   | you                                                                           | no      |
| `WEB_APP_URL`                             | your Vercel web address                                                   | you                                                                           | no      |
| `NUM_PROXIES`                             | `2`                                                                       | fixed                                                                         | no      |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | from 1.1                                                                  | you                                                                           | secret  |
| `RAZORPAY_WEBHOOK_SECRET`                 | you choose                                                                | you                                                                           | yes     |
| `CLOUDINARY_URL`                          | from 2.6                                                                  | you                                                                           | yes     |
| `BREVO_API_KEY` / `DEFAULT_FROM_EMAIL`    | from 2.7                                                                  | you                                                                           | yes     |
| `EXPO_ACCESS_TOKEN`                       | from 2.1                                                                  | you                                                                           | yes     |
| `CRON_SECRET`                             | you choose a long random string                                           | you                                                                           | yes     |
| `SENTRY_DSN`                              | from 2.8                                                                  | you                                                                           | no      |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`  | alerts from the website: `python manage.py generate_vapid_keys`, once     | you                                                                           | private |
| `VAPID_SUBJECT`                           | contact for the browsers' push services, e.g. `mailto:help@yourdomain.in` | you                                                                           | no      |
| `PLATFORM_COMMISSION_PERCENT`             | e.g. `5.00` (decision 6.3)                                                | you                                                                           | no      |

On **GitHub** → Settings → Secrets and variables → Actions (for the 15-minute cleanup job in
`.github/workflows/cron.yml`), three things:

- Secret `CRON_SECRET`: the same value as on Render.
- Secret `API_URL`: the Render address, for example `https://ils-api.onrender.com`, with no slash
  at the end.
- Variable (the **Variables** tab, not Secrets) `CRON_ENABLED` set to `true`. **Without it the job
  never runs at all**, even with both secrets set.

This job is what cancels orders no shop answered, cancels unpaid online orders, re-sends stuck
refunds, and keeps the free server and database awake. Two things to know about GitHub's schedules:
they often run some minutes late, and GitHub switches a scheduled workflow off after 60 days with no
activity in the repository (it emails you; turn it back on under Actions). For anything you can't
afford to miss, point an outside scheduler (for example cron-job.org) at the same endpoint as well.

On **Vercel**: `VITE_SENTRY_DSN`. (The Razorpay _public_ key does not need to be set here: the API
sends it along with each payment. Only the **secret** stays on Render.)

For the **mobile builds**, in `mobile/eas.json` under the `preview` and `production` profiles:
`EXPO_PUBLIC_API_URL` set to `https://<render-address>/api/v1` (I will make this edit once I have
the address) and `EXPO_PUBLIC_SENTRY_DSN`.

---

## 4. One-time setup steps after the accounts exist

1. **Razorpay webhook:** in Razorpay → Account & Settings → Webhooks → Add. URL
   `https://<render-address>/api/v1/payments/razorpay/webhook/`. Tick exactly these events:
   `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`. Use the
   same secret as `RAZORPAY_WEBHOOK_SECRET` on Render. (Without the webhook, a customer who closes
   the app right after paying could be charged with no order. The app also confirms payments
   itself, so the webhook is the safety net.)
   Do this in **test mode** first, pay once with a test card, and check the order reaches the shop.
2. **Pincode data:** download the India Post "All India Pincode Directory" CSV from data.gov.in
   (search "All India Pincode Directory"), save it, and give me the file path. It powers the
   area search. About 150,000 rows; the import command already exists.
3. **Category data:** nothing needed, it is in the repo.
4. **First admin account:** on the server run `python manage.py createsuperuser` (Render →
   Shell). Use a real email and a strong password.
5. **Domain (optional but recommended):** see 6.2.

---

## 5. Things on a real phone

- **An Android phone** (Android 8 or newer) with USB debugging or just the ability to install an
  APK. This is the only way to check location permission, the keyboard, push messages and speed.
  Today the app has only been run in a desktop browser.
- Install the test build: after `scripts\buildandroid.bat`, Expo gives a link and QR code. Open it
  on the phone and install.
- **Before that build is useful** the app needs an API address the phone can reach (section 3).
  Until the hosted API exists, tell me your PC's local network address (run `ipconfig`, look for
  "IPv4 Address", for example `192.168.1.20`) and I will make a **test-only** build that talks to
  your PC over Wi-Fi.
- An **iPhone** for iOS testing (see 1.2).

---

## 6. Decisions only you can make

### 6.1 How shops get paid (the big one)

- **Option A, simple:** all online money lands in _your_ Razorpay account and you pay shops out
  weekly yourself (bank transfer). Easy to start, but you are holding other people's money and must
  keep accounts straight.
- **Option B, Razorpay Route:** Razorpay splits the money to each shop automatically. Better
  long-term, needs each shop's bank details and Razorpay approval.
- **Cash on delivery** works either way, with the shop keeping the cash and the platform fee billed
  later.
- _Tell me A or B._ I'm building A first (the data model already stores each order's fee and what
  the shop earns), so B is an addition later.

### 6.2 A domain name

- Recommended. About ₹700–1,200 a year at any registrar.
- Needed for: emails that don't land in spam (SPF/DKIM), a stable web address, a Play Store
  listing that looks trustworthy.
- _Tell me the name once you buy it,_ and add the DNS records Brevo and Vercel show you.

### 6.3 Platform fee

- The default is **5%** of the item total, taken from each delivered order. Change it with
  `PLATFORM_COMMISSION_PERCENT`, or per shop in the admin.

### 6.4 Delivery rules

- Today each shop sets its own radius, fee, free-delivery-above and minimum order. Confirm you
  want this, or whether the platform should set limits (for example a maximum 10 km radius).

### 6.5 Cancellation and refunds

- Customers can cancel until the shop accepts. After that only the shop can. Confirm, and tell me
  how refunds should work for online payments (full refund when the shop cancels or rejects;
  anything else?).

### 6.6 App name, icon and wording

- Is **IndianLocalStore** the final name? Do you have a logo? (There's a placeholder icon.) The
  Play Store needs a 512×512 icon, a 1024×500 banner and 2–8 screenshots. I can produce
  screenshots from the running app (the demo-deck tooling does this).
- The Android package id is `in.indianlocalstore.app`. It **can't change after you publish**, so
  confirm it now (or change it first).

### 6.7 Languages

- English only today. Hindi and Kannada are planned. Say if you want them before the pilot.

---

## 7. For the pilot

- **5–10 real shops** willing to try it: owner name, shop name, phone, address, and what they sell.
  I can add them with `seed`-style scripts, or they register themselves in the app.
- A person who will **approve shops** (check their documents) in the admin screen every day.
- A person who answers the **support** phone/email.
- A short **onboarding message** for shop owners (I can draft it).

---

## 8. What's built, and what's left that doesn't need you

Everything below works and is tested against fake versions of the real services, so the moment you
give a key it should just work.

**Built (backend, tested):** the 15-minute cleanup endpoint and its GitHub schedule; automatic
cancellation of orders nobody answers; online payments, the webhook, refunds and unpaid-order
expiry; signed photo uploads; shop documents with admin approval (approving needs ID and shop proof);
status emails and notices to shop owners; receipts and refund emails; customer-to-shop chat with
unread counts and notifications; code checks in GitHub (lint, format, types, all tests).

**Demo without accounts:** `mock-server/` fakes Razorpay and Cloudinary. Run
`scripts\startdemo.bat` to see online payment and photo upload working today (see its README). It
does not replace the real test-mode check in section 4.

**Offline demo app:** `scripts\buildofflinedemoandroid.bat` builds **ILS Offline Demo**, an app with the server built in that needs no computer, Wi-Fi or internet (see the mock-server README). The real app contains none of the demo code, and `npm run checkdemo --workspace mobile` proves it. Building it needs your `eas login` once.

**Built (website):** pay online and "Pay now" on an unpaid order; customer and shop-owner chat; shop
logo and banner upload; a Verification page for shop papers; a Settings page.

**Built (mobile app):** chat for shoppers and shop owners; shop logo and banner (gallery or camera);
a Verification screen. These were checked in the app's browser build, not yet on a real phone.

**Left, no input needed from you** (I will continue with these):

- Mobile: "pay online" (needs a development build first), editing a shop's details and hours, a
  State → District → Area location picker, a faster Home list, stock history.
- Product photos (backend and both apps).
- Shop payouts, once you decide 6.1.

The status of each is in `dev-tracker/11-task-tracker.md` (top rows are the newest).

---

## 9. Quick checklist

- [ ] Razorpay test keys, and start activation (1.1)
- [ ] Apple Developer enrolment, if iOS is wanted (1.2)
- [ ] Google Play Console (1.3)
- [ ] Business details and legal facts (1.4)
- [ ] Expo account, `eas login`, `eas init` (2.1)
- [ ] Firebase project and FCM key uploaded to Expo (2.2)
- [ ] Supabase project and `DATABASE_URL` (2.3)
- [ ] Render service and its address (2.4)
- [ ] Vercel project (2.5)
- [ ] Cloudinary `CLOUDINARY_URL` (2.6)
- [ ] Brevo key and verified sender (2.7)
- [ ] Sentry DSNs (2.8)
- [ ] Uptime monitor (2.9)
- [ ] Pincode CSV file (4.2)
- [ ] An Android phone (5)
- [ ] Decisions 6.1 to 6.7
- [ ] 5–10 pilot shops (7)

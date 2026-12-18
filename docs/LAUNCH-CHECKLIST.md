# Launch checklist

The order to follow to put IndianLocalStore in front of real customers. Tick each box as you go.
Details for each service (what to click, which variable) are in `NEEDED-FROM-YOU.md`; the short
hosting answer is in `requiredfromdev.txt`.

Never put a real key, password or token in a file, a chat or git. Keys go in the hosting dashboard.

---

## Phase 0: Decide (a day, no accounts needed)

- [ ] Final app name and Android package id (`in.indianlocalstore.app`; it cannot change after you
      publish).
- [ ] Platform fee percentage (default 5%).
- [ ] How shops get paid online (weekly bank transfer by you, or Razorpay Route later).
- [ ] Refund rules (the draft says 7 days after delivery for online orders).
- [ ] A support email and phone that someone reads, and a **grievance officer** (name, email, phone).
- [ ] Domain name, if you want emails that don't land in spam (about Rs 700 to 1,200 a year).

## Phase 1: Legal pages (takes days, start early)

The privacy policy and terms of use are already in the website (`/privacy`, `/terms`) and the app
(Profile screen, and the sign-up screen links). They carry a "draft" notice until you finish this.

- [ ] Open `packages/shared/src/legal.ts` and fill `LEGAL_DETAILS` (business name, address, emails,
      commission, payout schedule, court city, grievance officer).
- [ ] Have a lawyer who knows India's Digital Personal Data Protection Act 2023 and the Consumer
      Protection (E-Commerce) Rules 2020 read both pages. Update the text in the same file.
- [ ] Set `LEGAL_IS_DRAFT` to `false` in that file (removes the draft notice from website and app).
- [ ] Note the public address of the privacy page (`https://<your-site>/privacy`). Razorpay
      activation and the Play Store both ask for it.

## Phase 2: Accounts (free tiers are enough)

- [ ] Render (backend, and the website if you host it there)
- [ ] Supabase (database, region Mumbai)
- [ ] Brevo (email) and a verified sender address
- [ ] Expo (builds the phone app) and `npx eas-cli login`
- [ ] GitHub (already done)

Later, not needed to start: Razorpay, Cloudinary, Firebase, Sentry, Google Play Console.

## Phase 3: Put the backend online

- [ ] Supabase: copy the transaction pooler address (port 6543), add `?sslmode=require`.
- [ ] Render: create the service from `render.yaml`; fill the blank values it asks for
      (`DATABASE_URL`, `BREVO_API_KEY`, `DEFAULT_FROM_EMAIL`, hosts and web address).
- [ ] Open `https://<render-address>/api/health/`: it should answer OK.
- [ ] On the live server, once: `python manage.py migrate`
- [ ] Once: `python manage.py loaddata fixtures/categories.json`
- [ ] Once: `python manage.py import_pincodes <India Post CSV>` (State / District / Area lists)
- [ ] Once: `python manage.py createsuperuser` (so you can approve shops in the admin)

## Phase 4: Put the website online

- [ ] The website is already in `render.yaml` (service `ils-web`), so the same Blueprint creates it
      next to the API. If you rename `ils-api`, change the address in its `/api` rewrite too. To use
      Vercel instead, delete `ils-web` and use `web/vercel.json`.
- [ ] Put the website's address into the API's `WEB_APP_URL`, `CSRF_TRUSTED_ORIGINS` (and
      `CORS_ALLOWED_ORIGINS` if you set it).
- [ ] Open the site: shops list, search, sign-up (a real code should arrive by email), sign-in.
- [ ] Sign in to the admin (`/admin/`) and approve a test shop.

## Phase 5: Build the phone app that talks to the live server

- [ ] In `mobile/eas.json` set `EXPO_PUBLIC_API_URL` (`https://<render-address>/api/v1`) in the
      `preview` profile (and `production` later).
- [ ] Build: `npx eas-cli build --platform android --profile preview`
      (free queue can take hours; the build itself takes about 20 minutes).
- [ ] Install the APK on a real phone.
- [ ] Walk through: open the app (animated start-up screen, then Home), sign up, set an area, find a
      shop, add to cart, place a cash order, see it as the shop owner, accept it, mark delivered.
- [ ] Check Profile > Privacy policy and Terms of use open and read well.

## Phase 6: Seed the first shops

- [ ] 5 to 10 real shops: owner name, shop name, phone, address, what they sell.
- [ ] They register as shop owners, upload papers (verification), you approve them in the admin.
- [ ] Each shop adds products, stock and opening hours. Check one end to end on the phone.

## Phase 7: Before you tell customers

- [ ] Someone checks the admin for new shops every day.
- [ ] Someone answers support (email or phone) and the grievance contact.
- [ ] A short message for shop owners on how to use the app (the website has a Seller area).
- [ ] An uptime monitor on `/api/health/` (UptimeRobot, free).
- [ ] The GitHub scheduled clean-up job: set the `CRON_SECRET` and `API_URL` secrets **and** the
      repository variable `CRON_ENABLED` = `true` (see `NEEDED-FROM-YOU.md`, section 3). Without
      the variable it never runs. It also keeps the free server awake. GitHub turns schedules off
      after 60 days without repository activity, so check the Actions tab now and then.
- [ ] Test once with a second phone: customer and shop owner at the same time.

## Phase 8: Add when ready (each optional)

- [ ] Online payment: Razorpay test mode first, webhook, then activation. Until then cash works.
      The website and the phone app both show "Pay online" as soon as the server has the keys.
      Test on a real phone with Razorpay's test card or UPI id before going live.
- [ ] Shop and product photos: Cloudinary key.
- [ ] Order alerts in the phone's notification panel: Firebase key uploaded to Expo, and a build
      with the live address (the offline demo cannot do this).
- [ ] Crash reports: Sentry. Make three projects (backend, website, phone). Put the DSNs in
      `SENTRY_DSN` (Render API), `VITE_SENTRY_DSN` (Render `ils-web`) and
      `EXPO_PUBLIC_SENTRY_DSN` (the `env` of the `preview` and `production` profiles in
      `mobile/eas.json`). The offline demo never sends reports.
- [ ] Alerts in the website, even when it is closed: run
      `python manage.py generate_vapid_keys` once on the server, then set `VAPID_PUBLIC_KEY`,
      `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a contact address) on Render. The switch then appears
      in the website's Settings.
- [ ] Play Store: Play Console, privacy page address, 512x512 icon, 1024x500 banner, screenshots.
- [ ] iPhone app: Apple Developer Program.

---

## What is NOT ready yet (so you aren't surprised)

- The privacy and terms text is a draft until Phase 1 is done.
- Online payment from the phone app opens Razorpay's own page inside the app. It is built and its
  helper code is tested, but it has only been tried with the pretend sheet of the demo app, never
  with real Razorpay keys. Try it in Razorpay test mode first (Phase 8).
- Browser alerts, phone crash reports and real phone alerts are built but off until you add their
  keys (see Phase 8). Nothing breaks without them.
- The phone screens have been checked in a browser build and on one phone, not on many devices.

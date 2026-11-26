# Mock server

Stand-ins for the paid services, so the apps can be demoed and tried end to end without accounts
or keys. Nothing here is used in production.

| It pretends to be | What works                                                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Razorpay**      | Create an order, refund a payment, a fake checkout sheet (`checkout.js`) with Pay / fail / Close, and signed webhooks (`payment.captured`, `payment.failed`, `refund.processed`) sent to the backend.             |
| **Cloudinary**    | Signed photo uploads (the signature is really checked, so a changed folder is refused), resized image links, private document links that expire, and a grey placeholder for images it never received (demo data). |

Emails already print in the backend's terminal, so they need no stand-in.

It has no dependencies. Everything is kept in memory, so restarting it forgets payments and photos.

## Run a full demo

```powershell
scripts\startdemo.bat
```

(`scripts/startdemo.sh` on Mac or Linux.) That opens three windows: this server on port 4010, the
backend on 8000 pointed at it, and the website on 5173. The very first time, set up the database:

```powershell
cd backend
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py createcachetable
.venv\Scripts\python manage.py seed_demo
```

Then sign in as a demo shopper, add something to the cart, choose **Pay online** at checkout and press
**Pay**. The order reaches the shop at once, and about a second later the mock sends the webhook (the
backend ignores it as a repeat, which is the point). **Simulate a failed payment** leaves the sheet
open, like the real one. Reject the order as the shop and the refund shows up here a moment later.

To run only this server: `scripts\startmock.bat` or `npm run mock`.

## How the pieces connect

The backend and website already know how to talk to Razorpay and Cloudinary; the demo scripts only
change where they look, through environment variables:

| Variable                                            | Value                                                     | Read by |
| --------------------------------------------------- | --------------------------------------------------------- | ------- |
| `RAZORPAY_KEY_ID`, `_KEY_SECRET`, `_WEBHOOK_SECRET` | `rzp_test_mock`, `mock_key_secret`, `mock_webhook_secret` | backend |
| `RAZORPAY_API_BASE`                                 | `http://localhost:4010/v1`                                | backend |
| `CLOUDINARY_URL`                                    | `cloudinary://mock_api_key:mock_api_secret@mockcloud`     | backend |
| `CLOUDINARY_API_BASE`, `CLOUDINARY_DELIVERY_BASE`   | `http://localhost:4010/v1_1`, `.../res`                   | backend |
| `VITE_RAZORPAY_SCRIPT_URL`                          | `http://localhost:4010/mock/razorpay/checkout.js`         | website |

With none of them set (the real setup), everything points at the real services.

## Settings of the mock itself

All optional; they are read in `src/config.mjs`.

| Variable                                              | Default                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `MOCK_PORT`                                           | `4010`                                                                               |
| `MOCK_PUBLIC_URL`                                     | `http://localhost:<port>`                                                            |
| `MOCK_WEBHOOK_URL`                                    | `http://localhost:8000/api/v1/payments/razorpay/webhook/` (empty turns webhooks off) |
| `MOCK_WEBHOOK_DELAY_MS`                               | `1000`                                                                               |
| `RAZORPAY_KEY_ID` / `_KEY_SECRET` / `_WEBHOOK_SECRET` | as in the table above                                                                |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET`  | `mockcloud`, `mock_api_key`, `mock_api_secret`                                       |

`GET http://localhost:4010/` shows how many orders, payments, refunds and uploads it holds.

## Demo app on phones

For showing the apps to people who have no account and nothing installed but the demo app:

1. **Start the demo server** on a computer: `scripts\demoserver.bat` (`scripts/demoserver.sh`). It
   makes its own database (`backend/demo.sqlite3`), adds demo shops that are open around the clock,
   starts this mock server, and runs the backend in demo mode on port 8000. Windows asks once whether
   Node and Python may use the network; allow private networks.
2. **Build the app**: `scripts\builddemoandroid.bat` (or `builddemoios.bat`). It needs Expo set up
   once (`npx eas-cli login`, `npx eas-cli init` in `mobile`). The build service makes an app named
   **ILS Demo** with its own app id, so it installs beside the real one. By default the app is
   pointed at this computer's Wi-Fi address; pass a public address instead to demo from anywhere:
   `scripts\builddemoandroid.bat https://my-demo.example.com/api/v1`.
3. **Install it** from the link Expo gives (Android) and open it. The first screen offers
   **I'm a shopper** and **I run a shop**. One tap signs in as the ready-made demo account.

How it works: the backend's `DEMO_MODE` turns on `POST /auth/demo/`, which signs in as the first demo
shopper or shop owner. A normal server answers "not found" there. The build is told it is a demo
through `EXPO_PUBLIC_DEMO=1`, which also allows plain-http addresses so a PC on Wi-Fi can be reached.

Limits: phones must be on the same Wi-Fi as the computer running the demo server (unless you host
it publicly), and paying online is not in the mobile app yet, so demo orders use cash.

## Not mocked

- **Expo push messages.** The backend only sends them when an Expo access token is set, so in a demo
  the in-app notifications work and the phone pushes do not.
- **The mobile app's payment sheet.** Paying online on mobile needs Razorpay's native SDK, which isn't
  in the app yet.

## Tests

```powershell
npm test --workspace @ils/mock-server
```

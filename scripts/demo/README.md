# Demo deck

Makes the team demo PDF from the running apps, so it always shows the real screens. Everything
it produces goes to `out/`, which git ignores.

1. Start the API, the website (`npm run dev:web`) and the mobile browser build
   (`npm run web` in `mobile/`), with the demo data loaded (`python manage.py seed_demo`).
2. Add a week of orders to the demo shop (optional, but it makes the earnings screens real):

   ```powershell
   cd backend
   python manage.py shell -c "exec(open(r'..\scripts\demo\demo_orders.py').read())"
   ```

3. Install the one extra tool, without saving it to the project:

   ```powershell
   npm install --no-save playwright-core
   ```

4. Take the screenshots. Pass the passwords that `seed_demo` printed:

   ```powershell
   $env:DEMO_PASSWORDS = '{"demo-customer-1@example.com":"...","demo-customer-2@example.com":"...","demo-seller-1@example.com":"..."}'
   node scripts/demo/shopper.mjs
   node scripts/demo/seller.mjs
   node scripts/demo/web.mjs
   ```

5. Build the deck: `node scripts/demo/build.mjs`, then `node scripts/demo/render.mjs`. The PDF is
   `scripts/demo/out/IndianLocalStore-demo.pdf`.

The scripts use Edge or Chrome, found automatically (set `DEMO_BROWSER` to point at another one).
If a screen changes, retake it by running the matching script again. The slide text lives in
`build.mjs`.

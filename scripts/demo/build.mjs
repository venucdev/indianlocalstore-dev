import { writeFileSync, mkdirSync } from "node:fs";

import { pathToFileURL } from "node:url";
import { OUT, SHOTS } from "./lib.mjs";

const shotUrl = (name) => pathToFileURL(`${SHOTS}/${name}.png`).href;

const phone = (name, caption) => `
  <figure class="phone">
    <div class="phone__frame"><img src="${shotUrl(name)}" alt="${caption}" /></div>
    <figcaption>${caption}</figcaption>
  </figure>`;

const browser = (name, caption) => `
  <figure class="browser">
    <div class="browser__bar"><i></i><i></i><i></i><span>indianlocalstore</span></div>
    <img src="${shotUrl(name)}" alt="${caption}" />
    <figcaption>${caption}</figcaption>
  </figure>`;

const slide = (kicker, title, body, { tone = "" } = {}) => `
  <section class="slide ${tone}">
    <header><span class="kicker">${kicker}</span><h2>${title}</h2></header>
    ${body}
    <footer><b>IndianLocalStore</b><span>Team demo</span></footer>
  </section>`;

const phones = (items) =>
  `<div class="phones phones--${items.length}">${items.map(([n, c]) => phone(n, c)).join("")}</div>`;
const pair = (items) => `<div class="pair">${items.map(([n, c]) => browser(n, c)).join("")}</div>`;

const pages = [];

pages.push(`
  <section class="slide cover">
    <div class="cover__text">
      <span class="pill">Team demo</span>
      <h1>IndianLocalStore</h1>
      <p class="lead">Your street's shops, in your pocket.</p>
      <p>A hyper-local marketplace that connects neighbourhood shoppers with the shops around them: one app for shoppers, one for shop owners, and a website for both.</p>
      <p class="small">Bengaluru pilot · Android, iOS and web</p>
    </div>
    <div class="cover__art">
      <div class="phone__frame tilt-left"><img src="${shotUrl("m02-home")}" /></div>
      <div class="phone__frame tilt-right"><img src="${shotUrl("s01-dashboard")}" /></div>
    </div>
  </section>`);

pages.push(
  slide(
    "The idea",
    "Three experiences, one platform",
    `<div class="cards">
      <article class="card"><h3>Shoppers</h3><p>Find open shops within a few kilometres, browse what they stock, order for delivery or pickup, and follow the order until it arrives.</p></article>
      <article class="card card--orange"><h3>Shop owners</h3><p>Run the shop from a phone: accept orders, keep stock right, change prices, switch on a sale, and see what you earned today.</p></article>
      <article class="card card--sand"><h3>The platform</h3><p>One backend serves the website and both apps. Notifications reach each side as things happen, and money is tracked from the first order.</p></article>
    </div>
    <div class="stats">
      <div><b>6</b><span>demo shops around Koramangala</span></div>
      <div><b>150</b><span>products with sizes and offers</span></div>
      <div><b>929</b><span>automated tests passing</span></div>
      <div><b>3</b><span>ways in: Android, iOS, web</span></div>
    </div>`,
  ),
);

pages.push(
  slide(
    "Shopper app",
    "Find shops near you",
    phones([
      ["m02-home", "Home: your area, search, categories and the day's deals"],
      ["m03-home-shops", "Shops near you, closest first"],
      ["m04-categories", "Browse by what you need"],
      ["m05-nearby", "Nearby: pick the distance, filter by open now or delivers to me"],
    ]),
  ),
);

pages.push(
  slide(
    "Shopper app",
    "Browse and choose",
    phones([
      ["m06-shop", "A shop's page: hours, distance, delivery and minimum order"],
      ["m07-shop-products", "Everything it sells, with search"],
      ["m09-product-size", "Pick a size; the price and saving update"],
      ["m10-product-added", "Add to cart with one tap"],
    ]),
  ),
);

pages.push(
  slide(
    "Shopper app",
    "From cart to doorstep",
    phones([
      ["m11-cart", "The cart groups items by shop, with the minimum order shown"],
      ["m12-checkout", "Delivery or pickup, saved address, cash payment"],
      ["m14-order-placed", "Placed: the shop is told straight away"],
      ["m16-tracking", "Follow every step until it is delivered"],
    ]),
  ),
);

pages.push(
  slide(
    "Shopper app",
    "Stay in the loop",
    `<div class="split">
      <div class="phones phones--3">
        ${phone("m15-orders", "Your orders, active and past")}
        ${phone("m17-notifications", "Updates as the shop moves your order along")}
        ${phone("m18-profile", "Profile, addresses and settings")}
      </div>
      <ul class="points">
        <li><b>Real notifications.</b> Accepted, packing, on the way, delivered: each step shows up in the bell, on the website and in the app.</li>
        <li><b>Your area, your way.</b> Use GPS or a PIN code. Shops and delivery fees follow the place you choose.</li>
        <li><b>Cancel while it's early.</b> An order can be cancelled until the shop accepts it, and stock goes back automatically.</li>
      </ul>
    </div>`,
  ),
);

pages.push(
  slide(
    "Shop owner app",
    "Run the shop from your phone",
    phones([
      ["s01-dashboard", "Dashboard: open or close the shop, new orders, today's sales"],
      ["s03-orders-new", "New orders wait at the top, one tap to accept"],
      ["s05-orders-in-progress", "Orders in progress move forward step by step"],
      ["s06-order-detail", "Order details: customer, address, items and what you receive"],
    ]),
    { tone: "owner" },
  ),
);

pages.push(
  slide(
    "Shop owner app",
    "Stock, prices and earnings",
    phones([
      ["s07-products", "Products at a glance, with stock and a show/hide switch"],
      ["s08-product-editor", "Edit details, categories and sizes"],
      ["s09-product-stock", "Add stock, set a sale price, stop selling a size"],
      ["s10-earnings", "Earnings by day: gross, platform fee and what you keep"],
    ]),
    { tone: "owner" },
  ),
);

pages.push(
  slide(
    "Website · shoppers",
    "The same shopping, on a bigger screen",
    pair([
      ["w02-home-signed-in", "Home with categories, offers and shops around you"],
      ["w03-shop", "A shop's page with its products"],
    ]),
  ),
);

pages.push(
  slide(
    "Website · shoppers",
    "Product, checkout and order history",
    pair([
      ["w04-product", "Product page with sizes and savings"],
      ["w06-checkout", "Checkout: delivery or pickup, address, payment"],
    ]),
  ),
);

pages.push(
  slide(
    "Website · shoppers",
    "Orders and notifications",
    pair([
      ["w07-orders", "Every order and its status"],
      ["w08-notifications", "The notification bell, fed by the server"],
    ]),
  ),
);

pages.push(
  slide(
    "Website · shop owners",
    "A full back office in the browser",
    pair([
      ["w09-seller-dashboard", "Dashboard: sales today, orders, stock running low"],
      ["w10-seller-orders", "Orders to accept, prepare and deliver"],
    ]),
    { tone: "owner" },
  ),
);

pages.push(
  slide(
    "Website · shop owners",
    "Products and earnings",
    pair([
      ["w11-seller-products", "Catalogue with stock and visibility"],
      ["w12-seller-financials", "Financials: totals, day-by-day bars and every delivered order"],
    ]),
    { tone: "owner" },
  ),
);

pages.push(
  slide(
    "Under the hood",
    "How it fits together",
    `<div class="arch">
      <div class="arch__row">
        <div class="box box--green"><b>Website</b><span>React, works on phone and desktop</span></div>
        <div class="box box--green"><b>Android &amp; iOS app</b><span>Expo (React Native), one codebase</span></div>
      </div>
      <div class="arch__link">▼ &nbsp; shared rules, prices, order steps and wording &nbsp; ▼</div>
      <div class="box box--wide box--sand"><b>Shared package</b><span>Both apps follow the same order rules, so a button never offers a step the server would refuse</span></div>
      <div class="arch__link">▼ &nbsp; one secure API &nbsp; ▼</div>
      <div class="arch__row">
        <div class="box box--orange"><b>Django API</b><span>Orders, stock, cart, notifications, earnings</span></div>
        <div class="box box--orange"><b>Database</b><span>Shops, products, orders, history</span></div>
      </div>
    </div>
    <ul class="points points--wide">
      <li><b>Safe by design.</b> Stock can never go below zero, orders can't be placed twice, and every stock change is logged.</li>
      <li><b>Tested.</b> 929 automated tests across the API, the apps and the shared rules.</li>
      <li><b>Build scripts included.</b> One command each for web, Android and iOS.</li>
    </ul>`,
  ),
);

pages.push(
  slide(
    "Where we are",
    "What works today, and what's next",
    `<div class="two">
      <div class="panel">
        <h3>Working now</h3>
        <ul>
          <li>Find shops by GPS or PIN code, search, categories, deals</li>
          <li>Cart, checkout with cash, order tracking and cancellation</li>
          <li>Shop owner orders: accept, pack, deliver, with reasons for declines</li>
          <li>Products, sizes, stock, sale prices, show/hide</li>
          <li>Today's sales and earnings by day, with fees</li>
          <li>Notifications for shoppers and shops on web and mobile</li>
          <li>Demo data, build scripts, 929 tests</li>
        </ul>
      </div>
      <div class="panel panel--next">
        <h3>Next</h3>
        <ul>
          <li>Online payments (UPI and cards)</li>
          <li>Product and shop photos, KYC and shop approval</li>
          <li>Push alerts on real phones; emails</li>
          <li>Chat between shopper and shop; wishlist</li>
          <li>Hosting, and a first Android test build</li>
        </ul>
        <p class="note">Honest note: the apps have been checked in a browser and compile for Android and iOS, but have not yet been run on a physical phone.</p>
      </div>
    </div>`,
  ),
);

const css = `
@page { size: 1280px 720px; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; }
body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #1b2b25; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.slide { width: 1280px; height: 720px; position: relative; overflow: hidden; page-break-after: always; break-after: page; background: #f4faf7; padding: 40px 56px 56px; }
.slide.owner { background: #fff7ee; }
.slide header { display: flex; flex-direction: column; gap: 4px; margin-bottom: 22px; }
.kicker { font-size: 14px; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; color: #0f7b5f; }
.owner .kicker { color: #b45c00; }
h2 { font-size: 38px; line-height: 1.1; font-weight: 800; }
.slide footer { position: absolute; left: 56px; right: 56px; bottom: 18px; display: flex; justify-content: space-between; font-size: 12px; color: #6b7d75; }
.slide footer b { color: #0f7b5f; }
.cover { background: linear-gradient(135deg, #0b6a52 0%, #0f7b5f 55%, #2da57f 100%); color: #fff; display: flex; align-items: center; padding: 0 72px; }
.cover__text { flex: 1.25; display: flex; flex-direction: column; gap: 18px; max-width: 600px; }
.cover h1 { font-size: 60px; white-space: nowrap; line-height: 1; font-weight: 800; letter-spacing: -.02em; }
.cover .lead { font-size: 30px; font-weight: 600; color: #bff3de; }
.cover p { font-size: 18px; line-height: 1.5; color: #e4fff4; }
.cover .small { font-size: 14px; color: #bff3de; }
.pill { align-self: flex-start; background: rgba(255,255,255,.18); padding: 6px 14px; border-radius: 99px; font-size: 14px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.cover__art { flex: .75; display: flex; gap: 22px; justify-content: center; align-items: center; height: 100%; }
.cover__art .phone__frame { width: 226px; }
.tilt-left { transform: rotate(-5deg) translateY(30px); }
.tilt-right { transform: rotate(5deg) translateY(-30px); }
.phone__frame { background: #14201b; border-radius: 34px; padding: 9px; box-shadow: 0 18px 40px rgba(10,40,30,.28); }
.phone__frame img { display: block; width: 100%; border-radius: 26px; }
.phones { display: flex; gap: 26px; justify-content: center; align-items: flex-start; }
.phone { width: 232px; display: flex; flex-direction: column; gap: 12px; }
.phones--3 .phone { width: 226px; }
.phone figcaption { font-size: 14px; line-height: 1.35; text-align: center; color: #3b4d45; padding: 0 4px; }
.phone .phone__frame { height: 454px; overflow: hidden; }
.phone .phone__frame img { width: 100%; object-fit: cover; object-position: top; }
.pair { display: flex; gap: 28px; justify-content: center; }
.browser { width: 580px; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 14px 34px rgba(10,40,30,.22); border: 1px solid #d3e0da; display: flex; flex-direction: column; }
.browser__bar { display: flex; align-items: center; gap: 6px; background: #e8f0ec; padding: 9px 12px; }
.browser__bar i { width: 10px; height: 10px; border-radius: 50%; background: #b8c8c0; display: block; }
.browser__bar span { margin-left: 10px; font-size: 11px; color: #6b7d75; background: #fff; padding: 3px 14px; border-radius: 8px; flex: 1; }
.browser img { display: block; width: 100%; height: 392px; object-fit: cover; object-position: top left; }
.browser figcaption { padding: 12px 16px; font-size: 14px; color: #3b4d45; background: #fff; border-top: 1px solid #e3ece7; }
.cards { display: flex; gap: 22px; }
.card { flex: 1; background: #d6f6e8; border-radius: 22px; padding: 26px; min-height: 250px; }
.card--orange { background: #ffe0bd; }
.card--sand { background: #ece7dc; }
.card h3 { font-size: 26px; margin-bottom: 10px; }
.card p { font-size: 17px; line-height: 1.5; color: #28403a; }
.stats { display: flex; gap: 22px; margin-top: 26px; }
.stats div { flex: 1; background: #fff; border-radius: 18px; padding: 18px 20px; box-shadow: 0 4px 14px rgba(10,40,30,.08); display: flex; flex-direction: column; gap: 2px; }
.stats b { font-size: 44px; color: #0f7b5f; line-height: 1; }
.stats span { font-size: 15px; color: #4a5d55; }
.split { display: flex; gap: 36px; align-items: flex-start; }
.split .phones { flex: 0 0 auto; gap: 20px; }
.points { list-style: none; display: flex; flex-direction: column; gap: 16px; flex: 1; padding-top: 18px; }
.points li { background: #fff; border-radius: 16px; padding: 16px 18px; font-size: 16px; line-height: 1.45; box-shadow: 0 4px 14px rgba(10,40,30,.08); }
.points li b { color: #0f7b5f; }
.points--wide { flex-direction: row; padding-top: 20px; }
.points--wide li { flex: 1; }
.arch { display: flex; flex-direction: column; gap: 10px; align-items: center; }
.arch__row { display: flex; gap: 20px; width: 100%; }
.arch__link { font-size: 13px; color: #6b7d75; letter-spacing: .04em; }
.box { flex: 1; border-radius: 16px; padding: 14px 18px; display: flex; flex-direction: column; gap: 3px; }
.box b { font-size: 19px; }
.box span { font-size: 14px; color: #33463f; }
.box--wide { width: 100%; flex: none; }
.box--green { background: #d6f6e8; }
.box--orange { background: #ffe0bd; }
.box--sand { background: #ece7dc; }
.two { display: flex; gap: 28px; }
.panel { flex: 1; background: #fff; border-radius: 22px; padding: 26px 30px; box-shadow: 0 4px 14px rgba(10,40,30,.08); }
.panel h3 { font-size: 26px; margin-bottom: 14px; color: #0f7b5f; }
.panel--next h3 { color: #b45c00; }
.panel ul { list-style: none; display: flex; flex-direction: column; gap: 11px; }
.panel li { font-size: 17px; line-height: 1.4; padding-left: 26px; position: relative; }
.panel li::before { content: "✓"; position: absolute; left: 0; color: #0f7b5f; font-weight: 800; }
.panel--next li::before { content: "→"; color: #b45c00; }
.note { margin-top: 16px; font-size: 14px; line-height: 1.45; color: #6b4a1b; background: #fff3e0; border-radius: 12px; padding: 12px 14px; }
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(
  `${OUT}/deck.html`,
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>IndianLocalStore demo</title><style>${css}</style></head><body>${pages.join("\n")}</body></html>`,
);
console.log("pages", pages.length);

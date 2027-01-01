# Coco and Lime online shop

The website (`site/`) plus two small server functions (`netlify/functions/`) that
work out postage and open a secure Stripe checkout. Hosted on Netlify.

## What you need before it goes live

1. **Domain**: register cocoandlime.com.au (needs your ABN).
2. **Stripe account**: sign up at stripe.com/au. Copy your *secret key*
   (Developers > API keys). Use the test key (sk_test_…) first.
3. **Netlify account** (free): netlify.com.

## Settings to add in Netlify

Site configuration > Environment variables:

| Name | Value |
|---|---|
| STRIPE_SECRET_KEY | your Stripe secret key |

## Things to change in the files

- `netlify/lib/settings.mjs`: Australia Post's box sizes and prices (they usually change each
  July), what each box costs you, the $1 bubble wrap charge, the card fee and the room left for bubble wrap.
  HQ > Settings > Postage costs (`config/postage`) overrides these. The postage price covers postage, box, wrap and
  Stripe's fee on the whole order, rounded up to 5c.
- `site/assets/products.json`: prices and the weight of each product type in grams
  (`weight`) and its measured size in cm without bubble wrap (`dims`).
- `site/assets/scents.json`: the scent descriptions and the scoring behind the scent finder.
- Anything with `class="tbc"` or `"check": true` is a guess waiting to be confirmed. It shows
  in yellow on previews and is hidden on the live site. Remove the marker once it's right.
- Text in square brackets [like this] across the pages.

## Deals and banners

Tara manages these in HQ > Sales and banners, with no publishing needed. They're saved in the HQ
database (`docs` collections `deals` and `banners`). `netlify/functions/promos.mjs` gives the shop
the live ones, `site/assets/deals.js` holds the rules, and checkout works the saving out again
itself before adding it as a Stripe coupon.

Coupon codes are in `coupons`. The box in the cart only shows, and codes only work, while
`config/coupons` has `on`. Codes are never sent to the shop in `promos.mjs`: the cart checks a typed
code with `coupon.mjs`, and checkout checks it again.

`config/scentFinder` holds the scent finder's on/off switch and Tara's edits, which
`site/assets/finder.js` lays over `site/assets/scents.json`.

## Supplier invoices

HQ keeps these in `bills` (details) and `billfiles` (each photo or PDF). They're read straight from the
database by signed-in HQ users only. Never add a public function that serves them.

## Website wording, markets, video and gifts

- The cart always has a "This is a gift" tick, shown on the Packing screen. The gift note is off unless `gift` is switched on.
- HQ > Website wording edits the documents `config/words` and the collection `markets`. Blank wording stays off the site (`data-word` and `data-need` in the pages, filled by `showWords` in `site/assets/app.js`).
- HQ > Sales and banners has show or hide switches: `config/scentFinder`, `coupons`, `gift`, `video`, `pickup`. The home page video is `site/assets/video/home.mp4` and starts hidden.
- Coupon codes can have a limit on uses, counted from paid Stripe sessions and imported orders.
- Phones and small tablets (under 1100px) use the Menu button in the header, handled in `app.js`. Home page fragrances open `scent-finder.html?scent=Name`, and product pages show the same descriptions.
- HQ's menu is grouped in `MENU`. On phones, tables marked `lean` show each row as two short lines (`k`, `n`, `v`, `a`, `p`, `x` classes on the cells).
- The trailing leaves are `site/assets/img/leaf-*.svg`, placed by the leaves block in `style.css` (`main` corners, `.edge`, `.sprig`, `.vine`, `.vines`, footer).

## Order emails and phone notifications
- `lib/orders-mail.mjs` emails the shopper and the shop once per paid order and sends phone notifications. The thank-you page triggers it; the hourly job catches orders where that page never opened. `mailed` remembers what was sent.
- Phone notifications (`lib/push.mjs`, `site/hq/sw.js`) carry no content. The key pair is made on first use and kept in `keys/push`. They work without Resend.
- Back-in-stock requests are in `waiting` and are deleted once emailed, or after 180 days.

## Ready to open and backups
- HQ's first screen lists what is left before opening (`readyCard`) until everything is done or `config/ready` has `hide`. `config/backup` keeps when HQ was last backed up, and `backupCard` asks for another after 35 days.
- Shoppers enter their postcode in the cart before they see a postage price (Tara's choice). It has to be a real one (`netlify/lib/postcodes.mjs`), but the price is the same everywhere because every box and mailer is Australia Post flat rate.
- Express orders use Australia Post's prepaid Express Post boxes and mailer (same sizes, postage included), everything else the regular ones.
- Free regular postage is an offer Tara switches on in HQ > Sales and banners (`config/freePost`: amount, dates, on). It counts what's left after sales, deals and codes; Express is never free. `hq-free-post` gives HQ the figures for its money check.
- Rewards: the reward only comes off full-price items that aren't in a deal, and needs the minimum spend on them set in HQ > Settings > Rewards (`rewardMin`, $35). The same check runs on orders typed into HQ and on the Market day screen.
- Visitors and carts (HQ > Website > Visitors and carts): `site/assets/app.js` sends a few small messages a visit to `/api/seen` (`netlify/functions/seen.mjs`), which adds to `visits/<day>` and keeps unfinished carts in `opencarts` for 7 days. Anonymous: no cookies, ids or addresses. Only the live address is counted, never browsers that have opened HQ. Limits: 30 a minute per address (Netlify's rate limit) and 5,000 messages a day.
- Rewards sign-up alerts: `submission-created.mjs` tells Tara by phone and email, each with a switch (`joinPush`, `joinMail`).
- Rewards are online only until `marketRewards` is switched on (HQ > Settings > Rewards). Off: market sales earn nothing, the Market day screen has no customer or reward, and the market wording is hidden (`data-rwif="market"`).
- Rewards extras (`netlify/lib/rewards.mjs`, switches and amounts in HQ > Settings > Rewards): points are added as soon as a website order is paid, 20 points for joining once per person, a $5 reward code emailed at 100 points, a friend code ($10 off for both with a $50 minimum, `friendMin`) and a birthday month treat ($5 off with a $35 minimum, or a percentage: `bdayOff`, `bdayKind`, `bdayMin`). Codes for one person live in the `codes` collection, never in the public `promos` output. `credits/<Stripe session>` records that an order's points were added, by the website or by HQ's import, so they're never added twice. Without `RESEND_API_KEY`, points are still added but no codes are made or promised. Rewards emails only go to people who joined or agreed, between 8am and 8pm Perth time, with an unsubscribe link.
- An order of exactly 1 Medium Tin, 2 Medium Tins or 1 Large Tin goes in Australia Post's Extra Small flat rate padded mailer; everything else goes in boxes. Each of the three can be put back in a box in HQ > Settings > Postage costs.

## Security
- HQ's data is protected by the database's own rules (`supabase/setup.sql`): only signed-in people listed in `hq_users` can read or change it. Every `hq-*` function that returns or changes anything calls `hqUser` first.
- HQ's first password can only be set while `HQ_SETUP_CODE` (12 or more characters) is saved in Netlify. Leave it unset otherwise.
- The security headers are in `netlify.toml`. Always put typed text through `esc()`, and keep customer details out of `console` messages and phone notifications.

## Two-step sign-in for HQ
- Turned on in HQ > Settings. A recovery code (stored hashed in `recovery`) turns it off if the phone is lost.
- Run `supabase/two-step.sql` once in the Supabase SQL Editor so the database asks for the code too.

## Unfinished cart emails

`cart-reminders.mjs` runs hourly on the live site and emails people who ticked the box in the cart,
once each, through Resend. Off until Tara turns it on in HQ > Sales and banners, and it also needs
`RESEND_API_KEY` in Netlify.

## Forms

The Coco and Lime Rewards sign-up and wholesale/custom enquiry forms use Netlify Forms.
Submissions appear in Netlify under Forms, and Netlify can email them to you. Rewards sign-ups are also
added to HQ > Customers by `submission-created.mjs`.
- Fun extras (HQ > Website > Fun extras; `site/assets/fun.js`, `hunt.js`, `light.js`, `netlify/lib/fun.mjs`, `netlify/functions/fun.mjs`): light the candle, scent vote, secret discount hunt (a surprise: nothing mentions it until someone taps an item), a cart candle that fills towards free postage, and customer photos. Settings are `config/light`, `vote`, `hunt`, `meter` and `wall`. All three that save something share `/api/fun`, because Netlify's plan allows two rate-limit rules and `seen.mjs` has the other. Votes go in `votes/<poll>`, hunt codes in `codes` (`for: 'hunt'`), counted in `hunts/<round>`. Results, limits and codes never go in the public `promos` output.
- Customer photos wait in `sent` and `sentpics`, which only HQ can read, and are deleted after 90 days if they're not used. The server strips hidden details (place, time, phone) from each one. Approving in HQ copies a photo to `wall` and `wallpics`, which `photo?wall=` serves for an hour at a time, so it's gone soon after Tara deletes it.
- Every website switch can have a start and end (`start`, `end` beside its `on`, Perth time, with or without a clock time): `isOn` and `statusOf` in `site/assets/deals.js`. Sections keep theirs in `config/site` under `when`, Rewards extras in `config/settings` under `when`. Nothing runs at the set time: the website, cart and checkout work out what's on each time they're asked, so changes need no publish.
- Shared links: `netlify/edge-functions/product-head.js` puts each product's own title, description, photo and price in `product.html` before it's sent, because Facebook and others don't run scripts. If it fails, the page goes out as it was. Google's product list is `/products.xml` (`products-feed.mjs`), made from what's live in HQ. Its postage is for one item and never less than the cart would charge. Both get their wording from `site/assets/about.js`.

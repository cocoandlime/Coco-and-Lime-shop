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
  July), what each box costs you, the $1 bubble wrap charge and the room left for bubble wrap.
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

## Unfinished cart emails

`cart-reminders.mjs` runs hourly on the live site and emails people who ticked the box in the cart,
once each, through Resend. Off until Tara turns it on in HQ > Sales and banners, and it also needs
`RESEND_API_KEY` in Netlify.

## Forms

The Coco and Lime Rewards sign-up and wholesale/custom enquiry forms use Netlify Forms.
Submissions appear in Netlify under Forms, and Netlify can email them to you. Rewards sign-ups are also
added to HQ > Customers by `submission-created.mjs`.

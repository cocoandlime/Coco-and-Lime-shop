# Coco and Lime online shop

The website (`site/`) plus two small server functions (`netlify/functions/`) that
get Australia Post prices and open a secure Stripe checkout. Hosted on Netlify.

## What you need before it goes live

1. **Domain**: register cocoandlime.com.au (needs your ABN).
2. **Stripe account**: sign up at stripe.com/au. Copy your *secret key*
   (Developers > API keys). Use the test key (sk_test_…) first.
3. **Australia Post API key** (free): register for the Postage Assessment
   Calculator (PAC) API at developers.auspost.com.au.
4. **Netlify account** (free): netlify.com.

## Settings to add in Netlify

Site configuration > Environment variables:

| Name | Value |
|---|---|
| STRIPE_SECRET_KEY | your Stripe secret key |
| AUSPOST_API_KEY | your Australia Post PAC key |
| FROM_POSTCODE | the postcode you post parcels from |

## Things to change in the files

- `netlify/lib/shop.mjs`: the $1 bubble wrap charge, packing space, which
  Australia Post services to offer, the packaging weight.
- `site/assets/products.json`: prices and the estimated weight of each product
  type: boxed weight in grams (`weight`) and boxed size in cm (`dims`).
- `site/assets/scents.json`: the scent descriptions and the scoring behind the scent finder.
- Anything with `class="tbc"` or `"check": true` is a guess waiting to be confirmed. It shows
  in yellow on previews and is hidden on the live site. Remove the marker once it's right.
- Text in square brackets [like this] across the pages.

## Deals and banners

Tara manages these in HQ > Sales and banners, with no publishing needed. They're saved in the HQ
database (`docs` collections `deals` and `banners`). `netlify/functions/promos.mjs` gives the shop
the live ones, `site/assets/deals.js` holds the rules, and checkout works the saving out again
itself before adding it as a Stripe coupon.

## Unfinished cart emails

`cart-reminders.mjs` runs hourly on the live site and emails people who ticked the box in the cart,
once each, through Resend. Off until Tara turns it on in HQ > Sales and banners, and it also needs
`RESEND_API_KEY` in Netlify.

## Forms

The Coco and Lime Rewards sign-up and wholesale/custom enquiry forms use Netlify Forms.
Submissions appear in Netlify under Forms, and Netlify can email them to you. Rewards sign-ups are also
added to HQ > Customers by `submission-created.mjs`.

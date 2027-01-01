// Postage settings. The prices here (boxes, postage, bubble wrap and card fee) are the starting ones:
// anything Tara changes in HQ > Settings > Postage costs is used instead, without a publish.
export const SETTINGS = {
  bubbleWrap: 1.0,          // bubble wrap and tape, for each parcel
  cardPercent: 1.65,        // Stripe's fee on an Australian card: this much of the whole payment...
  cardFixed: 0.30,          // ...plus this. Both are built into the postage price, so the shop gets its costs back
  packagingGrams: 150,      // box, tape and bubble wrap added to the parcel weight
  // Australia Post boxes, smallest first. The shop picks the smallest box the whole
  // order fits in. Sizes are inside measurements in cm; cost is what you pay per box for Parcel Post.
  // regular is the flat-rate postage for that size (up to 5 kg). Express orders go in Australia Post's prepaid Express Post
  // boxes, which are the same sizes: express is the price of one with its postage included.
  // Australia Post usually changes these prices each July: update them here.
  boxes: [
    { name: 'Small',        length: 22,   width: 16,   height: 7,    cost: 2.55, regular: 11.70, express: 17.15 },
    { name: 'Medium',       length: 24,   width: 19,   height: 12,   cost: 2.95, regular: 16.00, express: 22.15 },
    { name: 'Large',        length: 39,   width: 28,   height: 14,   cost: 3.70, regular: 20.25, express: 27.40 },
    // fullest: the most this box is trusted to hold in cubic cm, bubble wrap included. An estimate, not yet
    // tested: it stops at 2 Diffusers + 2 Black Monaco (14,012).
    { name: 'Extra Large',  length: 44,   width: 27.7, height: 16.8, cost: 4.20, regular: 24.45, express: 35.90, fullest: 14100 }
  ],
  // Australia Post's Extra Small flat rate padded mailer (28 x 21.5 cm, 35c each in a 10 pack), used only for an order that is
  // exactly one of these. These prices include both the mailer and the postage.
  // Express orders go in Australia Post's Express Post padded mailer instead (Tara's choice). Tara has checked
  // that they fit without bubble wrap; with it is untested. on: starts off, so these go in boxes until
  // Tara turns padded mailers on in HQ > Settings > Postage costs. use: which of the three go in one while it's on.
  mailer: { on: false, name: 'Extra Small padded mailer', expressName: 'Extra Small Express Post padded mailer', cost: 0, regular: 10.55, express: 13.55,
    holds: { '1 Medium Tin': { 'Medium Tin': 1 }, '2 Medium Tins': { 'Medium Tin': 2 }, '1 Large Tin': { 'Large Tin': 1 } },
    use: { '1 Medium Tin': true, '2 Medium Tins': true, '1 Large Tin': true } },
  // Whole orders Tara has packed by hand that are tighter than the sums below allow. An order that is exactly
  // one of these, or the same with items left out, goes in that box. Nothing else is packed this tightly.
  packedByHand: [
    { box: 'Large', items: { 'Reed Diffuser': 2, 'Black Monaco': 2 } },
    { box: 'Large', items: { 'Reed Diffuser': 2, 'Rose Gold': 2 } },
    { box: 'Large', items: { 'Reed Diffuser': 2, 'Black Monaco': 1, 'Rose Gold': 1 } }   // Rose Gold is the smaller jar
  ],
  wrapCm: 1.5,              // bubble wrap adds this much to each side length of an item (about 7 mm all round)
  flatRateMaxGrams: 5000,   // the most one Australia Post box can weigh at these prices
  maxUnits: 80,             // more items than this: ask the shopper to get in touch
  services: {               // which Australia Post services to offer
    AUS_PARCEL_REGULAR: 'Australia Post Parcel Post',
    AUS_PARCEL_EXPRESS: 'Australia Post Express Post'
  }
};

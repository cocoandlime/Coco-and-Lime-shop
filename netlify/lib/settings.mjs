// Postage settings
export const SETTINGS = {
  bubbleWrap: 1.0,          // added to every Australia Post quote
  packagingGrams: 150,      // box, tape and bubble wrap added to the parcel weight
  // Australia Post boxes, smallest first. The shop picks the smallest box the whole
  // order fits in. Sizes are inside measurements in cm; cost is what you pay per box.
  // regular/express are Australia Post's flat-rate postage for that size (up to 5 kg).
  // Australia Post usually changes these prices each July: update them here.
  boxes: [
    { name: 'Small',        length: 22,   width: 16,   height: 7,    cost: 2.55, regular: 11.70, express: 15.20 },
    { name: 'Medium',       length: 24,   width: 19,   height: 12,   cost: 2.95, regular: 16.00, express: 20.00 },
    { name: 'Large',        length: 39,   width: 28,   height: 14,   cost: 3.70, regular: 20.25, express: 24.75 },
    // fullest: the most this box holds in cubic cm, bubble wrap included. 2 Diffusers + 2 Black Monaco is
    // 14,012 and Tara has packed that: it fits, but it's tight. So nothing fuller goes in one.
    { name: 'Extra Large',  length: 44,   width: 27.7, height: 16.8, cost: 4.20, regular: 24.45, express: 32.95, fullest: 14100 }
  ],
  wrapCm: 1.5,              // bubble wrap adds this much to each side length of an item (about 7 mm all round)
  flatRateMaxGrams: 5000,   // the most one Australia Post box can weigh at these prices
  maxUnits: 80,             // more items than this: ask the shopper to get in touch
  services: {               // which Australia Post services to offer
    AUS_PARCEL_REGULAR: 'Australia Post Parcel Post',
    AUS_PARCEL_EXPRESS: 'Australia Post Express Post'
  }
};

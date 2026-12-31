// Postage settings
export const SETTINGS = {
  bubbleWrap: 1.0,          // added to every Australia Post quote
  packagingGrams: 150,      // box, tape and bubble wrap added to the parcel weight
  maxParcelGrams: 22000,    // Australia Post's limit for one parcel
  // Australia Post boxes, smallest first. The shop picks the smallest box the whole
  // order fits in. Sizes are inside measurements in cm; cost is what you pay per box.
  // regular/express are Australia Post's flat-rate postage for that size (up to 5 kg).
  // Australia Post usually changes these prices each July: update them here.
  boxes: [
    { name: 'Small',        length: 22,   width: 16,   height: 7,    cost: 2.55, regular: 11.70, express: 15.20 },
    { name: 'Medium',       length: 24,   width: 19,   height: 12,   cost: 2.95, regular: 16.00, express: 20.00 },
    { name: 'Large',        length: 39,   width: 28,   height: 14,   cost: 3.70, regular: 20.25, express: 24.75 }
  ],
  wrapCm: 1.5,              // bubble wrap adds this much to each side length of an item (about 7 mm all round)
  flatRateMaxGrams: 5000,   // Australia Post boxes get size-based postage up to 5 kg
  // Your own boxes, outside measurements. Australia Post charges these by weight or size, whichever is more
  // (size: 4 litres counts as 1 kg). Every one here is just under 20 litres, so it posts at the 3 to 5 kg price
  // to anywhere in Australia. Prices are from the July 2026 guide.
  ownBoxes: [[41, 32, 15], [36, 29, 19], [33, 33, 18], [30, 25, 26], [46, 36, 12], [36, 36, 15], [44, 30, 15], [52, 25, 15]],
  ownBoxPostage: { regular: 24.45, express: 32.95 },
  ownBoxCost: 3.70,         // what a bigger box of your own costs you
  cardboardCm: 1,           // outside of a box minus the inside
  maxUnits: 80,             // more items than this: ask the shopper to get in touch
  services: {               // which Australia Post services to offer
    AUS_PARCEL_REGULAR: 'Australia Post Parcel Post',
    AUS_PARCEL_EXPRESS: 'Australia Post Express Post'
  }
};

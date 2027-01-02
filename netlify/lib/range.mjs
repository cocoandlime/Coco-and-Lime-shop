// The range as it is now: products.json with HQ's own products, fragrances and order on top.
// If the database can't be reached, it's the built-in range.
import catalogue from '../../site/assets/products.json';
import { mergeRange } from '../../site/assets/range.js';
import { configured } from './hq.mjs';
import { getDoc } from './db.mjs';

export async function liveRange() {
  try { return mergeRange(catalogue, configured() ? await getDoc('config', 'range') : null); } catch { return mergeRange(catalogue); }
}

// The "Send us your photo" page. The photo is made smaller here before it's sent, which also drops hidden details such as where it was taken.
import { send } from './fun.js';
const $ = id => document.getElementById(id); let pic = '';
CL.promos().then(p => { if (!p.wall) { $('ph').hidden = true; $('ph_shut').hidden = false; } });
async function shrink(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), c = document.createElement('canvas'); if (Math.min(b.width, b.height) < 200) throw new Error('That photo is very small. Please choose a bigger one.');
  for (const [side, q] of [[1400, .84], [1200, .78], [1000, .68], [800, .6]]) {
    const k = Math.min(1, side / Math.max(b.width, b.height)); c.width = Math.max(50, Math.round(b.width * k)); c.height = Math.max(50, Math.round(b.height * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', q); if (u.length < 800000) return u;
  }
  throw new Error('That photo couldn’t be made small enough to send. Please try another one.');
}
$('ph_f').onchange = async e => {
  const f = e.target.files[0]; pic = ''; $('ph_i').hidden = true; $('ph_e').textContent = ''; if (!f) return;
  try { pic = await shrink(f); $('ph_i').src = pic; $('ph_i').hidden = false; } catch (x) { e.target.value = ''; $('ph_e').textContent = /^That/.test(x.message) ? x.message : 'That photo couldn’t be opened. Please try a JPG or PNG.'; }
};
$('ph').onsubmit = async e => {
  e.preventDefault(); const stop = (t, id) => { $('ph_e').textContent = t; $(id).focus(); };
  if (!pic) return stop('Please choose a photo.', 'ph_f'); if (!$('ph_n').value.trim()) return stop('Please tell us your first name.', 'ph_n'); if (!$('ph_a').checked) return stop('Please tick the box so we know we can use your photo.', 'ph_a');
  const b = $('ph_go'); b.disabled = true; b.textContent = 'Sending…'; $('ph_e').textContent = '';
  try { await send({ op: 'photo', photo: pic.split(',')[1], name: $('ph_n').value, words: $('ph_w').value, agree: true, company: $('ph_c').value }); $('ph').hidden = true; $('ph_done').hidden = false; $('ph_done').focus(); scrollTo({ top: 0 }); }
  catch (x) { $('ph_e').textContent = x.message; }
  b.disabled = false; b.textContent = 'Send my photo';
};

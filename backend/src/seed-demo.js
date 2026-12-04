// Realistic demo data for the final demo: more verified shops with services, several device owners,
// and requests at every stage (draft, open with quotes, booked job, closed job) so lists and search look like real use.
// Run AFTER `npm run seed`. Safe to run more than once: if the demo owner Ayesha already exists, it does nothing.
// `npm run seed:demo -- --reset` first deletes ONLY the accounts this script made (and everything they own), then loads it again:
// use it after a rehearsal so the demo starts from the same state. Base accounts (admin, owner, fixit, laptopcare, gadgetclinic) are kept.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./db');
const migrate = require('./migrate');

const PASSWORD = process.env.SEED_PASSWORD || 'Revive@2026';
const photo = (name) => fs.readFileSync(path.join(__dirname, 'seed-photos', name));
const daysAgo = (d, h = 0) => new Date(Date.now() - d * 864e5 - h * 36e5);
const daysAhead = (d, hour) => { const t = new Date(Date.now() + d * 864e5); t.setUTCHours(hour - 5, 0, 0, 0); return t; };

const SHOPS = [
  ['Saddar Phone Doctor', 'saddarphone@revive.demo', 'Shop 4, Abdullah Haroon Road, Saddar, Karachi', 24.8607, 67.0280, 'Mon–Sat 11am–10pm', '0301-2223344',
    [['Screen replacement', 'Phone', 4000, 1], ['Back glass replacement', 'Phone', 3000, 2], ['Water damage cleaning', 'Phone', 2500, 3]]],
  ['Tariq Road Mobile Care', 'tariqroad@revive.demo', 'Plot 18, Tariq Road, PECHS Block 2, Karachi', 24.8721, 67.0603, 'Daily 12pm–11pm', '0322-5556677',
    [['Screen replacement', 'Phone', 5000, 1], ['Camera repair', 'Phone', 3500, 2], ['Tablet screen repair', 'Tablet', 6500, 3]]],
  ['North Nazimabad Laptop Hub', 'laptophub@revive.demo', 'Block H, North Nazimabad, Karachi', 24.9420, 67.0430, 'Mon–Sat 10am–8pm', '0333-1212343',
    [['Keyboard replacement', 'Laptop', 5500, 2], ['Battery replacement', 'Laptop', 7000, 1], ['Windows reinstall and data backup', 'Laptop', 2000, 1]]],
  ['DHA Smart Repairs', 'dharepairs@revive.demo', 'Khayaban-e-Ittehad, DHA Phase 6, Karachi', 24.8000, 67.0650, 'Mon–Sat 11am–9pm', '0345-9090123',
    [['Screen replacement', 'Phone', 6000, 1], ['Smartwatch strap and battery', 'Smartwatch', 3000, 2], ['Laptop screen replacement', 'Laptop', 12000, 3]]],
  ['Johar Gadget Fix', 'joharfix@revive.demo', 'Block 15, Gulistan-e-Johar, Karachi', 24.9180, 67.1300, 'Daily 1pm–10pm', '0312-7878787',
    [['Charging port repair', 'Phone', 1200, 1], ['Battery replacement', 'Phone', 2200, 1], ['Tablet battery replacement', 'Tablet', 4000, 2]]],
  ['Clifton Mac & PC Clinic', 'macclinic@revive.demo', 'Boat Basin, Block 5, Clifton, Karachi', 24.8170, 67.0330, 'Mon–Fri 11am–8pm', '0300-3434343',
    [['Motherboard repair', 'Laptop', 9000, 4], ['SSD upgrade', 'Laptop', 3500, 1], ['Desktop PC tune-up', 'Desktop', 2500, 1]]],
];

const OWNERS = [
  ['Ayesha Khan', 'ayesha@revive.demo', '0300-1234567'],
  ['Bilal Ahmed', 'bilal@revive.demo', '0321-2345678'],
  ['Sana Malik', 'sana@revive.demo', '0333-3456789'],
  ['Usman Tariq', 'usman@revive.demo', '0345-4567890'],
];

async function userId(email) {
  const { rows } = await db.query('SELECT user_id FROM users WHERE email = $1', [email]);
  return rows[0]?.user_id;
}
async function shopId(email) {
  const { rows } = await db.query('SELECT s.shop_id FROM shops s JOIN users u ON u.user_id = s.user_id WHERE u.email = $1', [email]);
  return rows[0]?.shop_id;
}

// Creates a request with photos, sends it to shops and adds their quotes. Returns { requestId, quoteIds }.
async function request(ownerEmail, r) {
  const { rows } = await db.query(
    `INSERT INTO requests (owner_id, request_type, device_type, brand_model, description, condition, imei_serial, seller_declared, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10) RETURNING request_id`,
    [await userId(ownerEmail), r.type || 'repair', r.device, r.model, r.text, r.condition || null, r.imei || null, r.type === 'trade_in', r.status, r.at]);
  const requestId = rows[0].request_id;
  for (const p of r.photos) {
    await db.query('INSERT INTO request_photos (request_id, mime_type, data, created_at) VALUES ($1, $2, $3, $4)', [requestId, 'image/jpeg', photo(p), r.at]);
  }
  const quoteIds = {};
  for (const [email, price, days, note, status] of r.quotes || []) {
    const sid = await shopId(email);
    await db.query('INSERT INTO request_shops (request_id, shop_id, sent_at) VALUES ($1, $2, $3)', [requestId, sid, r.at]);
    if (price) {
      const q = await db.query(
        `INSERT INTO quote_offers (request_id, shop_id, type, price, turnaround_days, note, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING quote_id`,
        [requestId, sid, r.type === 'trade_in' ? 'offer' : 'quote', price, days, note, status || 'pending', new Date(r.at.getTime() + 5 * 36e5)]);
      quoteIds[email] = q.rows[0].quote_id;
    }
  }
  return { requestId, quoteIds };
}

async function job(quoteId, slot, { closed, outcome } = {}) {
  const { rows } = await db.query(
    `INSERT INTO jobs (quote_id, slot_time, status, erase_checklist_done, outcome, closed_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING job_id`,
    [quoteId, slot, closed ? 'closed' : 'booked', !!closed, outcome || null, closed ? slot : null]);
  await db.query('INSERT INTO job_status_logs (job_id, status, changed_at) VALUES ($1, $2, $3)', [rows[0].job_id, 'booked', slot]);
  if (closed) await db.query("INSERT INTO job_status_logs (job_id, status, changed_at) VALUES ($1, 'closed', $2)", [rows[0].job_id, slot]);
}

async function seedDemo() {
  await migrate();
  if (process.argv.includes('--reset')) {
    const emails = [...OWNERS.map((o) => o[1]), ...SHOPS.map((s) => s[1])];
    const { rowCount } = await db.query('DELETE FROM users WHERE email = ANY($1::text[])', [emails]);
    console.log(`Reset: removed ${rowCount} demo accounts and everything they owned.`);
  }
  if (await userId('ayesha@revive.demo')) {
    console.log('Demo data already loaded (ayesha@revive.demo exists). Nothing to do.');
    return;
  }
  if (!(await shopId('fixit@revive.demo'))) throw new Error('Run `npm run seed` first: the base demo shops are missing.');
  const hash = await bcrypt.hash(PASSWORD, 10);

  for (const [name, email, address, lat, lng, hours, phone, services] of SHOPS) {
    if (await userId(email)) continue;
    const u = await db.query("INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'shop') RETURNING user_id", [name, email, hash]);
    const s = await db.query(
      `INSERT INTO shops (user_id, shop_name, address, latitude, longitude, opening_hours, phone, is_verified)
       VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE) RETURNING shop_id`, [u.rows[0].user_id, name, address, lat, lng, hours, phone]);
    for (const [svc, cat, price, days] of services) {
      await db.query('INSERT INTO services (shop_id, service_name, device_category, starting_price, turnaround_days) VALUES ($1,$2,$3,$4,$5)',
        [s.rows[0].shop_id, svc, cat, price, days]);
    }
  }
  for (const [name, email, phone] of OWNERS) {
    if (!(await userId(email))) await db.query("INSERT INTO users (name, email, password_hash, role, phone) VALUES ($1,$2,$3,'owner',$4)", [name, email, hash, phone]);
  }

  // --- Ayesha (the demo owner): one request at each stage ---
  // Open with 3 quotes: used in the demo to compare and accept.
  await request('ayesha@revive.demo', {
    device: 'Phone', model: 'Samsung Galaxy A54', status: 'open', at: daysAgo(2, 3), photos: ['phone-cracked.jpg', 'phone-back.jpg'],
    text: 'Dropped it on the road. Screen is cracked across the top and touch does not work in the top corner. Phone still turns on.',
    quotes: [
      ['fixit@revive.demo', 6500, 1, 'Original Samsung screen, 3-month warranty.'],
      ['saddarphone@revive.demo', 5200, 2, 'Good-quality copy screen. Original costs Rs 7,000.'],
      ['tariqroad@revive.demo', 7400, 1, 'Original part, same-day if you drop it before 2pm.'],
    ],
  });
  // Booked job: used in the demo for the data-erase handover.
  const dell = await request('ayesha@revive.demo', {
    device: 'Laptop', model: 'Dell Inspiron 15 3520', status: 'accepted', at: daysAgo(5, 2), photos: ['laptop-keyboard.jpg'],
    text: 'Four keys stopped working (T, Y, G, H) after tea spilled on the keyboard. Everything else works.',
    quotes: [
      ['laptopcare@revive.demo', 6000, 2, 'Full keyboard replacement, original Dell part.', 'accepted'],
      ['laptophub@revive.demo', 6800, 3, 'Keyboard plus cleaning under the keys.', 'declined'],
    ],
  });
  await job(dell.quoteIds['laptopcare@revive.demo'], daysAhead(1, 12));
  // Open trade-in with 2 offers.
  await request('ayesha@revive.demo', {
    type: 'trade_in', device: 'Phone', model: 'iPhone 11 64GB', status: 'open', condition: 'working', imei: '356789104523671',
    at: daysAgo(1, 6), photos: ['phone-tradein.jpg'],
    text: 'Upgrading my phone. Battery health 81%, small scratch on the back, Face ID works. Box and cable included.',
    quotes: [
      ['fixit@revive.demo', 62000, 1, 'Price after a quick check in the shop.'],
      ['dharepairs@revive.demo', 65000, 1, 'Will confirm after inspection; cash on the spot.'],
    ],
  });
  // Closed trade-in from last week.
  const oppo = await request('ayesha@revive.demo', {
    type: 'trade_in', device: 'Phone', model: 'Oppo A57', status: 'accepted', condition: 'partly_working', imei: '861234056789012',
    at: daysAgo(9, 1), photos: ['phone-cracked-2.jpg'],
    text: 'Old phone, screen cracked and speaker is weak. Selling it as it is.',
    quotes: [['joharfix@revive.demo', 9000, 1, 'Will use it for parts.', 'accepted']],
  });
  await job(oppo.quoteIds['joharfix@revive.demo'], daysAgo(6), { closed: true, outcome: 'harvest_parts' });

  // --- Other owners: fill the shops' inboxes ---
  await request('bilal@revive.demo', {
    device: 'Tablet', model: 'Samsung Galaxy Tab A8', status: 'open', at: daysAgo(1, 2), photos: ['tablet-cracked.jpg'],
    text: 'Glass cracked in the corner after my son dropped it. Display still works.',
    quotes: [['fixit@revive.demo'], ['tariqroad@revive.demo', 6000, 3, 'Glass and touch panel replacement.'], ['joharfix@revive.demo']],
  });
  await request('sana@revive.demo', {
    device: 'Phone', model: 'Redmi Note 12', status: 'open', at: daysAgo(0, 5), photos: ['phone-back.jpg'],
    text: 'Phone charges very slowly and only when the cable is held at an angle.',
    quotes: [['fixit@revive.demo'], ['joharfix@revive.demo', 1200, 1, 'Charging port replacement.'], ['saddarphone@revive.demo']],
  });
  await request('usman@revive.demo', {
    device: 'Laptop', model: 'HP Pavilion 14', status: 'open', at: daysAgo(3, 4), photos: ['laptop-2.jpg'],
    text: 'Laptop is very slow and the battery lasts only 40 minutes. Want a new battery and an SSD if worth it.',
    quotes: [['laptopcare@revive.demo', 9500, 2, 'Battery plus 512GB SSD, data copied over.'], ['macclinic@revive.demo', 11000, 2, 'Original battery and Samsung SSD.'], ['laptophub@revive.demo']],
  });
  await request('bilal@revive.demo', {
    type: 'trade_in', device: 'Smartwatch', model: 'Apple Watch Series 6', status: 'open', condition: 'working', imei: 'FH7XK2M1Q9',
    at: daysAgo(2, 1), photos: ['watch.jpg'], text: 'Selling my watch, battery 85%, strap a bit worn. Charger included.',
    quotes: [['dharepairs@revive.demo', 28000, 1, 'Cash after checking it is not locked to an Apple ID.'], ['fixit@revive.demo']],
  });
  await request('sana@revive.demo', {
    device: 'Phone', model: 'Vivo Y21', status: 'draft', at: daysAgo(0, 2), photos: ['phone-cracked-2.jpg'],
    text: 'Screen flickers green lines after a fall.',
  });

  console.log('Demo data ready: 6 more verified shops, 4 owners, 9 requests with photos, quotes, 1 booked job and 1 closed job.');
  console.log(`Demo owner: ayesha@revive.demo (password ${PASSWORD}). Other new logins: bilal@, sana@, usman@ and the shop emails, all @revive.demo.`);
}

seedDemo()
  .then(() => db.pool.end())
  .catch((err) => { console.error('Demo seeding failed:', err.message); process.exit(1); });

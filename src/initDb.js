// Creates tables and seeds starter data. Safe to run more than once.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { query, pool } = require('./db');

const TIPS = [
  ['Use a surge protector on every sensitive device', 'surge_protection', 'Plug TVs, laptops, routers and decoders into a rated surge protector, not a bare extension board. Look for a joule rating of at least 600 and replace it every 2-3 years or after a big surge. Unplug fridges and ACs during stormy weather if you can.'],
  ['Wait before the fridge restarts', 'surge_protection', 'When power returns after dumsor, voltage often spikes or flickers. Fridges and ACs have compressors that can burn out if they restart instantly. Use a fridge guard or a timer delay, or switch them on manually 3-5 minutes after the lights stabilise.'],
  ['Stagger heavy appliances', 'appliance_load', 'Irons, kettles, water heaters and microwaves pull a lot of power. Run them one at a time, especially on an inverter or small generator. Add up the watts on each label so you never exceed your inverter or generator rating.'],
  ['Know your load: list what you must power', 'appliance_load', 'Write down the wattage of your essentials (LED bulbs ~10W, phone charger ~10W, laptop ~65W, TV ~100W, fridge ~150W). A 1kVA inverter can usually handle about 700W, so plan around the essentials rather than everything.'],
  ['Keep lead-acid batteries topped up and cool', 'battery_care', 'Keep inverter batteries in a ventilated, shaded spot. Check distilled water levels monthly on flooded batteries, never top up with tap water, and keep terminals clean and tight. Avoid draining below 50% regularly: it shortens battery life.'],
  ['Power bank habits that make them last', 'battery_care', 'Charge your power banks fully while there is light, and keep them out of hot cars. Charge phones to about 80% on the power bank first when you are stretching it through a long outage. Never charge unattended overnight on a cheap charger.'],
  ['Cut generator fuel use', 'fuel_saving', 'Run the generator only for what needs it, and not for lights alone: LED bulbs on a power bank or small inverter are far cheaper. Service the generator regularly, since a dirty air filter burns more fuel. Group tasks (cooking, ironing, charging) into one run.'],
  ['Generator safety: never indoors', 'safety', 'Generators produce carbon monoxide, which can kill silently. Run them outdoors, at least 6 metres from windows and doors, never in a garage or corridor. Let it cool before refuelling, and store fuel in approved containers away from living areas.'],
  ['Candles and fires during outages', 'safety', 'Prefer rechargeable lanterns and phone torches over candles or kerosene lamps. If you use a candle, keep it in a stable holder away from curtains and never leave it burning while you sleep or leave the room.'],
];

(async () => {
  try {
    await query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    console.log('Tables ready.');

    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@gridwatch.gh').toLowerCase();
    const adminPass = process.env.ADMIN_PASSWORD || 'Admin@12345';
    await query(
      `INSERT INTO users (name,email,password_hash,role,city,neighborhood,backup_setup)
       VALUES ('GridWatch Admin',$1,$2,'admin','Accra','Osu','inverter')
       ON CONFLICT (email) DO NOTHING`, [adminEmail, await bcrypt.hash(adminPass, 10)]);

    await query(
      `INSERT INTO users (name,email,password_hash,role,city,neighborhood,backup_setup)
       VALUES ('Ama Test','testuser@example.com',$1,'user','Accra','East Legon','power_bank')
       ON CONFLICT (email) DO NOTHING`, [await bcrypt.hash('password123', 10)]);

    const tipCount = (await query('SELECT COUNT(*)::int n FROM tips')).rows[0].n;
    if (tipCount === 0) {
      for (const [t, c, b] of TIPS) await query('INSERT INTO tips (title,category,body) VALUES ($1,$2,$3)', [t, c, b]);
      console.log('Seeded tips.');
    }

    const advCount = (await query('SELECT COUNT(*)::int n FROM advisories')).rows[0].n;
    if (advCount === 0) {
      const a = (await query('SELECT id FROM users WHERE email=$1', [adminEmail])).rows[0];
      await query(`INSERT INTO advisories (author_id,title,body,severity) VALUES ($1,$2,$3,$4)`,
        [a.id, 'Protect appliances when power returns', 'Voltage often spikes when supply is restored. Switch off or unplug fridges, ACs and TVs during an outage and switch them back on a few minutes after the lights stabilise.', 'warning']);
    }

    const repCount = (await query('SELECT COUNT(*)::int n FROM reports')).rows[0].n;
    if (repCount === 0) {
      const u = (await query(`SELECT id FROM users WHERE email='testuser@example.com'`)).rows[0];
      const demo = [
        ['Accra', 'East Legon', 'outage', 120, 'Lights off since evening, transformer humming.', 20],
        ['Accra', 'Madina', 'low_voltage', null, 'Bulbs dim, fridge struggling.', 90],
        ['Kumasi', 'Ahodwo', 'on', null, 'Power restored after 2 hours.', 150],
        ['Accra', 'East Legon', 'on', null, 'Back on now.', 600],
        ['Accra', 'Madina', 'outage', 180, 'Whole street out.', 900],
      ];
      for (const [city, area, status, dur, notes, minsAgo] of demo) {
        await query(
          `INSERT INTO reports (user_id,city,area,status,duration_min,notes,created_at)
           VALUES ($1,$2,$3,$4,$5,$6, NOW() - ($7 || ' minutes')::interval)`,
          [u.id, city, area, status, dur, notes, String(minsAgo)]);
      }
      console.log('Seeded demo reports.');
    }
    console.log(`Done. Admin login: ${adminEmail}`);
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { await pool.end(); }
})();

/**
 * Seeds the local (or remote) API with the demo community planets.
 * Usage: node scripts/seed-demo.mjs   (API_URL env overrides target)
 */
const API = process.env.API_URL ?? 'http://localhost:8787';

const DEMOS = [
  {
    creator: 'Yuki',
    id: 'demo-mochi',
    planetName: "Mochi's Meadow",
    cat: { id: 'demo-cat-mochi', name: 'Mochi', presetId: 'orange-tabby' },
    config: {
      theme: 'forest',
      seed: 305118472,
      timeOfDay: 'dawn',
      mood: 'warm-golden',
      building: 'cottage',
      decorations: ['trees', 'flowers', 'grass', 'pond', 'rocks', 'clouds', 'catcorner', 'butterflies'],
    },
  },
  {
    creator: 'Momo',
    id: 'demo-salty',
    planetName: 'The Salty Whisker',
    cat: { id: 'demo-cat-bubble', name: 'Bubble', presetId: 'white-fluffy' },
    config: {
      theme: 'ocean',
      seed: 88120344,
      timeOfDay: 'day',
      mood: 'warm-golden',
      building: 'lighthouse',
      decorations: ['trees', 'flowers', 'grass', 'rocks', 'clouds', 'catcorner', 'butterflies'],
    },
  },
  {
    creator: 'Aria',
    id: 'demo-sakura',
    planetName: 'Sakura Hill',
    cat: { id: 'demo-cat-hinata', name: 'Hinata', presetId: 'ragdoll' },
    config: {
      theme: 'sakura',
      seed: 512003887,
      timeOfDay: 'dusk',
      mood: 'rose-twilight',
      building: 'torii',
      decorations: ['trees', 'flowers', 'grass', 'pond', 'lanterns', 'clouds', 'catcorner', 'butterflies'],
    },
  },
  {
    creator: 'Chen Wei',
    id: 'demo-frostpine',
    planetName: 'Frostpine Hollow',
    cat: { id: 'demo-cat-nuomi', name: 'Nuomi', presetId: 'black-white' },
    config: {
      theme: 'snow',
      seed: 66029155,
      timeOfDay: 'night',
      mood: 'crisp-aurora',
      building: 'cabin',
      decorations: ['trees', 'rocks', 'pond', 'clouds', 'catcorner'],
    },
  },
  {
    creator: 'Sofia',
    id: 'demo-nebula',
    planetName: 'Nebula Nap',
    cat: { id: 'demo-cat-void', name: 'Void', presetId: 'black-white' },
    config: {
      theme: 'galaxy',
      seed: 412889301,
      timeOfDay: 'night',
      mood: 'soft-moonlight',
      building: 'observatory',
      decorations: ['trees', 'flowers', 'rocks', 'catcorner'],
    },
  },
  {
    creator: 'Lucas',
    id: 'demo-cloudpuff',
    planetName: 'Cloudpuff Gardens',
    cat: { id: 'demo-cat-cotton', name: 'Cotton', presetId: 'ragdoll' },
    config: {
      theme: 'dream',
      seed: 90512380,
      timeOfDay: 'dawn',
      mood: 'rose-twilight',
      building: 'mushroom',
      decorations: ['trees', 'flowers', 'mushrooms', 'grass', 'clouds', 'catcorner', 'butterflies'],
    },
  },
  {
    creator: 'Hana',
    id: 'demo-amber',
    planetName: 'Amber Fields',
    cat: { id: 'demo-cat-kinako', name: 'Kinako', presetId: 'orange-tabby' },
    config: {
      theme: 'forest',
      seed: 77103429,
      timeOfDay: 'dusk',
      mood: 'warm-golden',
      building: 'cottage',
      decorations: ['trees', 'flowers', 'grass', 'rocks', 'clouds', 'catcorner', 'butterflies'],
    },
  },
  {
    creator: 'Omar',
    id: 'demo-ivory',
    planetName: 'The Ivory Isle',
    cat: { id: 'demo-cat-pearl', name: 'Pearl', presetId: 'white-fluffy' },
    config: {
      theme: 'ocean',
      seed: 233810459,
      timeOfDay: 'dusk',
      mood: 'rose-twilight',
      building: 'lighthouse',
      decorations: ['trees', 'grass', 'rocks', 'clouds', 'catcorner'],
    },
  },
  {
    creator: 'Elif',
    id: 'demo-starlight',
    planetName: 'Starlight Perch',
    cat: { id: 'demo-cat-luna', name: 'Luna', presetId: 'gray-white' },
    config: {
      theme: 'sakura',
      seed: 18845512,
      timeOfDay: 'night',
      mood: 'soft-moonlight',
      building: 'torii',
      decorations: ['trees', 'flowers', 'grass', 'lanterns', 'clouds', 'catcorner', 'butterflies'],
    },
  },
];

const DEMO_PASSWORD = 'demo-planets-2026';

/**
 * Register-or-login per creator email → idempotent re-seeding:
 * every run updates the same demo accounts and their planets.
 */
async function session(displayName, slug) {
  const email = `${slug}@demo.catplanet`;
  const body = JSON.stringify({ email, password: DEMO_PASSWORD, displayName });

  let res = await fetch(`${API}/session/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  if (res.status === 409) {
    // already registered → log in
    res = await fetch(`${API}/session/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: DEMO_PASSWORD }),
    });
  }
  if (!res.ok) throw new Error(`session failed: ${res.status}`);
  const data = await res.json();
  return { token: data.token, user: data.user };
}

async function main() {
  const tokens = new Map();
  let ok = 0;
  for (const demo of DEMOS) {
    try {
      let entry = tokens.get(demo.creator);
      if (!entry) {
        const slug = demo.creator.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'creator';
        entry = await session(demo.creator, slug);
        tokens.set(demo.creator, entry);
      }
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${entry.token}`,
      };
      const catRes = await fetch(`${API}/me/cats/${demo.cat.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ name: demo.cat.name, type: 'virtual', personality: [], presetId: demo.cat.presetId }),
      });
      if (!catRes.ok) throw new Error(`cat ${catRes.status}`);
      const planetRes = await fetch(`${API}/me/planets/${demo.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          name: demo.planetName,
          catId: demo.cat.id,
          config: demo.config,
          visibility: 'public',
        }),
      });
      if (!planetRes.ok) throw new Error(`planet ${planetRes.status}`);
      ok++;
      console.log(`✓ ${demo.planetName} (by ${demo.creator})`);
    } catch (e) {
      console.error(`✗ ${demo.planetName}: ${e.message}`);
    }
  }
  console.log(`\nSeeded ${ok}/${DEMOS.length} demo planets into ${API}`);
  if (ok < DEMOS.length) process.exitCode = 1;
}

main();

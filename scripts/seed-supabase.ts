import { createClient } from '@supabase/supabase-js';

// Usage: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function upsertAdmin() {
  const username = 'admin';
  const password = 'admin';

  // Upsert user
  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('username', username)
    .limit(1)
    .single();

  if (existing) {
    console.log('Admin already exists:', existing.id);
    return existing.id;
  }

  const { data, error } = await supabase.from('users').insert([{ username, password_hash: password, display_name: 'Admin', is_admin: true }]).select('id').single();
  if (error) throw error;
  console.log('Created admin user:', data.id);
  return data.id;
}

async function seedMatchAndMarkets() {
  // Create a default match and 4 markets with outcomes
  const now = new Date();
  const lockTime = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
  const startTime = new Date(now.getTime() + 60 * 60 * 1000).toISOString();

  const { data: match } = await supabase.from('match_config').insert([{ home_team: 'Our FC', away_team: 'Rivals FC', start_time: startTime, lock_time: lockTime }]).select('id').single();
  const matchId = (match as any).id;
  console.log('Created match', matchId);

  // Helper: create market and outcomes
  async function createMarket(name: string, outcomes: { name: string; odds: number; seed?: number }[]) {
    const { data: market } = await supabase.from('markets').insert([{ match_id: matchId, name }]).select('id').single();
    const marketId = (market as any).id;
    const rows = outcomes.map((o) => ({ market_id: marketId, name: o.name, odds: o.odds, seed: o.seed ?? 0 }));
    const { error } = await supabase.from('outcomes').insert(rows);
    if (error) throw error;
    console.log('Created market', name);
  }

  await createMarket('Match Result', [
    { name: 'Home Win', odds: 2.0, seed: 50 },
    { name: 'Draw', odds: 3.0, seed: 30 },
    { name: 'Away Win', odds: 2.5, seed: 40 },
  ]);

  await createMarket('Total Goals', [
    { name: '0-2 goals', odds: 1.8, seed: 30 },
    { name: '3-4 goals', odds: 2.5, seed: 40 },
    { name: '5-6 goals', odds: 4.0, seed: 25 },
    { name: '7+ goals', odds: 8.0, seed: 15 },
  ]);

  await createMarket('Fight Occurrence', [
    { name: 'Fight - Yes', odds: 6.0, seed: 20 },
    { name: 'Fight - No', odds: 1.2, seed: 80 },
  ]);

  await createMarket('Total Cards', [
    { name: '0 cards', odds: 5.0, seed: 15 },
    { name: '1 card', odds: 3.5, seed: 25 },
    { name: '2 cards', odds: 2.0, seed: 35 },
    { name: '3+ cards', odds: 1.8, seed: 40 },
  ]);
}

async function main() {
  try {
    await upsertAdmin();
    await seedMatchAndMarkets();
    console.log('Seeding complete');
    process.exit(0);
  } catch (err) {
    console.error('Seeding error', err);
    process.exit(1);
  }
}

main();

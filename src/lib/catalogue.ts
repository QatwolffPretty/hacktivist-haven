import { createClient } from '@/lib/supabase/server';
import { previewsEnabled } from './preview';
import { programmes, referencePrices, type PriceMap } from './programmes';

type Catalogue = { mode: 'reference' | 'live' | 'unavailable'; prices: PriceMap };
/** Reference pricing is never a checkout offer; live mode never falls back to stale prices. */
export async function getCatalogue(): Promise<Catalogue> {
  if (process.env.HH_ENABLE_LIVE_CATALOGUE !== 'true') {
    return previewsEnabled() ? { mode: 'reference', prices: referencePrices } : { mode: 'unavailable', prices: {} };
  }
  try {
    const client = await createClient();
    const { data, error } = await client.from('membership_plans').select('programme_slug,kind,price_sen').eq('active', true);
    if (error || !data) return { mode: 'unavailable', prices: {} };
    const prices: PriceMap = {};
    for (const row of data) {
      const programme = programmes.find(p => p.id === row.programme_slug);
      if (!programme || !['MONTHLY', 'TRIAL'].includes(row.kind) || !Number.isSafeInteger(row.price_sen) || row.price_sen < 0) continue;
      const current = prices[programme.id] ?? {};
      if (row.kind === 'MONTHLY') current.monthly = row.price_sen;
      else current.trial = row.price_sen;
      prices[programme.id] = current;
    }
    return { mode: 'live', prices };
  } catch {
    return { mode: 'unavailable', prices: {} };
  }
}

/** Explicitly published special-programme marketing data, never checkout eligibility. */
export async function getSpecialProgrammeCatalogue() {
  if (process.env.HH_ENABLE_LIVE_CATALOGUE !== 'true') return [];
  try {
    const client = await createClient();
    const {data,error} = await client.rpc('public_special_programme_catalogue');
    if (error || !data) return [];
    return data.filter(row => Number.isSafeInteger(row.price_sen) && row.price_sen > 0);
  } catch {
    return [];
  }
}


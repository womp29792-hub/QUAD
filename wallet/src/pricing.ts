// Swap pricing — Core's validator-voted oracle (primary), market backup (fallback).
//
// Primary: Core x/oracle voted median, read over the Tendermint abci gRPC rail at
// /quad.oracle.v1.Query/ExchangeRate (per-denom, USD per DISPLAY token). The on-chain
// median IS the price — validators vote it in.
// Backup: when the oracle has no voted rate (code 22 / "key not found" — e.g. the vote
// feed is down), fall back to a live market price (CoinGecko), mirroring the feeder's
// own backup source, so a quote still resolves. The handling chain finalizes the real
// fill either way; this is an estimate, not a bound price.
//
// NOTE: the ExchangeRate response decode (a single LegacyDec string field) is wired to
// the proto shape but UNVERIFIED against a live vote (the oracle store is empty today).
// If the live shape differs it returns null and degrades to the backup — safe by design.
//
// QUAD is special: the oracle does not vote a USD rate for the stack-native token, and it is NOT
// a $1 anchor. Its real valuation is the live TQBI (Treasury QUAD Backing Index) — the seller
// module's BackingRatio (== distributor current_tqbi), read straight off chain state, see
// getQuadBackingRatio below.

import { readCached } from './queryCache';

const CORE_RPC = 'https://core.uquad.org/rpc';
const COINGECKO = 'https://api.coingecko.com/api/v3/simple/price';

// denom -> coingecko id, for the backup. Mirrors the oracle feeder's COINGECKO_IDS.
const COINGECKO_ID: Record<string, string> = {
  uatom: 'cosmos',
  uosmo: 'osmosis',
  untrn: 'neutron-3',
  uinj: 'injective-protocol',
  ueth: 'ethereum',
  upol: 'polygon-ecosystem-token',
  ubtc: 'bitcoin',
  upaxg: 'pax-gold',
  uusdc: 'usd-coin',
  udydx: 'dydx-chain',
  adydx: 'dydx-chain', // dYdX base denom is adydx (18dp); keep both keys priced
  ustrd: 'stride',
  utia: 'celestia',
  uakt: 'akash-network',
  uaxl: 'axelar',
  usol: 'solana',
  ulava: 'lava-network',
};

// USD=1 anchors (the feeder's static prices) — never need a market lookup. QUAD is deliberately
// NOT here: it's priced live off the mint's TQBI in getAssetPrice, never pinned to $1.
const STATIC_USD: Record<string, number> = { uusdc: 1 };

// Stack-internal tokens with NO market metric — short-circuit to no-price so we never cascade (and never
// touch the maxed core box) for them. QUAD is NOT here: it is priced live off the mint TQBI.
const NO_PRICE = new Set(['ubight', 'uobol', 'umali']);

export type PriceSource = 'oracle' | 'infra' | 'bridge' | 'backup' | 'static' | 'mint';
export interface AssetPrice {
  denom: string;
  usd: number; // USD per DISPLAY token
  source: PriceSource;
}

// ---- minimal protobuf for a single string field (request encode / response decode) ----

/** QueryExchangeRateRequest{ denom = 1 } -> hex for the abci `data` param. */
function encodeDenomRequest(denom: string): string {
  const bytes = new TextEncoder().encode(denom);
  const out = [0x0a, bytes.length, ...Array.from(bytes)]; // tag(field1,wire2), len, bytes
  return out.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Pull field 1 (a string) out of a base64 protobuf message, or null. */
function decodeStringField1(b64: string): string | null {
  let bytes: Uint8Array;
  try {
    const raw = atob(b64);
    bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  let i = 0;
  while (i < bytes.length) {
    const tag = bytes[i++];
    const field = tag >> 3;
    const wire = tag & 0x07;
    if (wire === 2) {
      let len = 0;
      let shift = 0;
      for (;;) {
        if (i >= bytes.length) return null;
        const b = bytes[i++];
        len |= (b & 0x7f) << shift;
        if (!(b & 0x80)) break;
        shift += 7;
      }
      if (field === 1) {
        try {
          return new TextDecoder().decode(bytes.slice(i, i + len));
        } catch {
          return null;
        }
      }
      i += len;
    } else if (wire === 0) {
      for (;;) {
        if (i >= bytes.length) return null;
        if (!(bytes[i++] & 0x80)) break;
      }
    } else if (wire === 1) {
      i += 8;
    } else if (wire === 5) {
      i += 4;
    } else {
      return null;
    }
  }
  return null;
}

// ---- oracle (primary) ----

export async function getOraclePrice(denom: string, rpc = CORE_RPC): Promise<number | null> {
  const url = `${rpc}/abci_query?path=%22/quad.oracle.v1.Query/ExchangeRate%22&data=0x${encodeDenomRequest(denom)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as { result?: { response?: { code?: number; value?: string | null } } };
    const r = j.result?.response;
    if (!r || r.code !== 0 || !r.value) return null; // code 22 = exchange_rate_not_found (no vote yet)
    const rate = decodeStringField1(r.value);
    const n = rate ? Number(rate) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

// ---- QUAD valuation: the live TQBI (Treasury QUAD Backing Index), USD per QUAD ----
//
// QUAD's price is NOT $1 and the oracle does not vote it. It's the seller module's BackingRatio —
// a LegacyDec string (== distributor's current_tqbi), read off chain state. Same abci rail and the
// same single-string-field decode as the oracle ExchangeRate; the request message is empty, so the
// `data` param is omitted (0x). It's dynamic at the source — every read reflects the current index.
export async function getQuadBackingRatio(rpc = CORE_RPC): Promise<number | null> {
  const url = `${rpc}/abci_query?path=%22/quad.seller.v1.Query/BackingRatio%22&data=0x`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as { result?: { response?: { code?: number; value?: string | null } } };
    const r = j.result?.response;
    if (!r || r.code !== 0 || !r.value) return null;
    const ratio = decodeStringField1(r.value);
    const n = ratio ? Number(ratio) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

// ---- backup (market) ----

export async function getBackupPrice(denom: string): Promise<number | null> {
  const id = COINGECKO_ID[denom];
  if (!id) return null;
  try {
    const res = await fetch(`${COINGECKO}?ids=${id}&vs_currencies=usd`);
    if (!res.ok) return null;
    const j = (await res.json()) as Record<string, { usd?: number }>;
    const n = j[id]?.usd;
    return typeof n === 'number' && n > 0 ? n : null;
  } catch {
    return null;
  }
}

// ---- bridge price surface (server-side core+public cascade; our endpoint, not rate-limited) ----

const BRIDGE_PRICE = 'https://bridge.uquad.org/api/bridge/intake/price';

export async function getBridgePrice(denom: string): Promise<number | null> {
  const symbol = denom.replace(/^u/, '').toUpperCase(); // uatom -> ATOM, upol -> POL
  try {
    const res = await fetch(`${BRIDGE_PRICE}?source_asset=${symbol}`);
    if (!res.ok) return null;
    const j = (await res.json()) as { status?: string; price_usd_exact?: string; price_usd?: number };
    if (j.status !== 'live') return null;
    const n = Number(j.price_usd_exact ?? j.price_usd);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

// ---- combined cascade: QUAD->TQBI; else static anchor -> core oracle -> infra -> bridge -> public ----

async function computeAssetPrice(denom: string): Promise<AssetPrice | null> {
  // QUAD: the live TQBI (seller BackingRatio) is its real USD price. No $1 fallback — degrade to no-price.
  // This is the ONE legitimate core read (the only TQBI source); cached by getAssetPrice below.
  if (denom === 'uquad') {
    const tqbi = await getQuadBackingRatio();
    return tqbi != null ? { denom, usd: tqbi, source: 'mint' } : null;
  }
  if (denom in STATIC_USD) return { denom, usd: STATIC_USD[denom], source: 'static' };
  if (NO_PRICE.has(denom)) return null; // never cascade (never touch core) for the unpriceable stack tokens
  // PREFER the BRIDGE price surface (server-side core-oracle + public cascade, served by the COMPILED core
  // oracle on the bridge box) so the wallet does NOT hammer the maxed-out public core RPC for prices. The
  // direct core oracle is only a fallback (and is empty today anyway); CoinGecko is the final net.
  const bridge = await getBridgePrice(denom);
  if (bridge != null) return { denom, usd: bridge, source: 'bridge' };
  const oracle = await getOraclePrice(denom); // direct core oracle — FALLBACK only (keeps load off core)
  if (oracle != null) return { denom, usd: oracle, source: 'oracle' };
  const backup = await getBackupPrice(denom); // direct public market — final safety net only
  if (backup != null) return { denom, usd: backup, source: 'backup' };
  return null;
}

// ---- combined cascade: QUAD->TQBI; static anchor; stack-internal->none; else bridge -> core oracle -> public ----
//
// Cached ~60s: prices barely move on a wallet timescale, and the cache dedupes the cascade across the
// portfolio's many denoms AND repeated tab mounts — so any core/CoinGecko traffic is capped to one hit per
// denom/min (a known-null is cached too, so unpriceable denoms don't re-cascade).
export async function getAssetPrice(denom: string): Promise<AssetPrice | null> {
  return readCached<AssetPrice | null>(`price:${denom}`, 60_000, () => computeAssetPrice(denom));
}

// ---- swap quote: USD cross-rate (estimate; the handling chain finalizes the fill) ----

export interface SwapQuote {
  payDenom: string;
  payAmount: number; // display units
  targetDenom: string;
  payUsd: number;
  targetUsd: number;
  rate: number; // target tokens per 1 pay token
  outAmount: number; // display units, before the handling chain's final fill
  priceSource: PriceSource; // 'backup' if either leg fell back; 'oracle' only if both live
  finalizedByChain: false; // the handling chain sets the real fill — this is a quote
}

export async function swapQuote(
  payDenom: string,
  payAmount: number,
  targetDenom: string,
): Promise<SwapQuote | null> {
  const [pay, target] = await Promise.all([getAssetPrice(payDenom), getAssetPrice(targetDenom)]);
  if (!pay || !target || target.usd <= 0) return null;
  const rate = pay.usd / target.usd;
  // Surface the most notable (least-authoritative) source on the pair, in this order: direct
  // public, then our bridge/infra surfaces, then the mint TQBI, then the core oracle, then static.
  const srcs: PriceSource[] = [pay.source, target.source];
  const order: PriceSource[] = ['backup', 'bridge', 'infra', 'mint', 'oracle', 'static'];
  const priceSource: PriceSource = order.find((s) => srcs.includes(s)) ?? 'oracle';
  return {
    payDenom,
    payAmount,
    targetDenom,
    payUsd: pay.usd,
    targetUsd: target.usd,
    rate,
    outAmount: payAmount * rate,
    priceSource,
    finalizedByChain: false,
  };
}

// ---- swap asset universe: the admitted assets a quote can be priced for ----
//
// "Admitted-for-admitted": both legs are assets Core's oracle votes a price for and
// the Bridge can hold in its source pools. `symbol` doubles as the upper-cased key
// used to read fill depth from the pool basket (bridge.ts poolAvailable). Keep this in
// step with the oracle's voted denoms + the basket's pool_assets.
export interface SwapAsset {
  denom: string; // base denom, e.g. 'uinj' (what the oracle is keyed by)
  symbol: string; // display + basket key, e.g. 'INJ'
}

export const SWAP_ASSETS: SwapAsset[] = [
  { denom: 'uusdc', symbol: 'USDC' },
  { denom: 'uinj', symbol: 'INJ' },
  { denom: 'untrn', symbol: 'NTRN' },
  { denom: 'uatom', symbol: 'ATOM' },
  { denom: 'uosmo', symbol: 'OSMO' },
  { denom: 'ustrd', symbol: 'STRD' },
  { denom: 'utia', symbol: 'TIA' },
  { denom: 'ulava', symbol: 'LAVA' },
  { denom: 'uakt', symbol: 'AKT' },
  { denom: 'uaxl', symbol: 'AXL' },
  { denom: 'adydx', symbol: 'DYDX' }, // dYdX base denom is adydx (18dp); held source, not currently a deliverable target
  { denom: 'ueth', symbol: 'ETH' },
  { denom: 'upol', symbol: 'POL' },
  { denom: 'ubtc', symbol: 'BTC' },
  { denom: 'upaxg', symbol: 'PAXG' },
  { denom: 'uquad', symbol: 'QUAD' },
  { denom: 'uzeph', symbol: 'ZEPH' }, // privacy-coin TARGET for the reverse rail (held asset -> real ZEPH out)
];

export function swapAsset(denom: string): SwapAsset | undefined {
  return SWAP_ASSETS.find((a) => a.denom === denom);
}

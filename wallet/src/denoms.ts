// Denom display: map any on-chain denom to a clean human name, correct decimals,
// and (for outside assets) a token logo.
//
// A wallet hides the plumbing. The user sees "OSMO" with its logo, never
// "ibc/13B2…" or which channel it crossed. Provenance detail belongs on the
// chain's own dense surfaces, not here.
//
// Logos for outside assets come from the Cosmos chain-registry — the registry
// you don't need for your own island chains, but which is canonical for the
// visitors (ATOM/OSMO/USDC/DYDX). Native stack tokens have no logo here and fall
// back to an accent-coloured initial.

import { useEffect, useState } from 'react';
import type { ChainConfig } from './chains';
import { readCached } from './queryCache';

export interface DisplayDenom {
  label: string;     // human ticker: OSMO, USDC, ATOM, DYDX, BIGHT…
  decimals: number;  // correct exponent (DYDX is 18 — must not render as 6)
  name?: string;     // full name (Osmosis, dYdX…)
  logo?: string;     // token image URL; undefined -> fallback avatar
}

const REG = 'https://raw.githubusercontent.com/cosmos/chain-registry/master';

// base-denom -> ticker + decimals + logo. One table, easy to extend.
const TICKERS: Record<string, DisplayDenom> = {
  uatom: { label: 'ATOM', name: 'Cosmos Hub', decimals: 6, logo: `${REG}/cosmoshub/images/atom.png` },
  uosmo: { label: 'OSMO', name: 'Osmosis', decimals: 6, logo: `${REG}/osmosis/images/osmo.png` },
  uusdc: { label: 'USDC', name: 'USD Coin', decimals: 6, logo: `${REG}/_non-cosmos/ethereum/images/usdc.png` },
  // Admitted intake assets can settle into a Bridge account's fee_balance (e.g. INJ from a
  // Cosmos-Hub ATOM→INJ buy). On the Bridge the `u`-prefix carries the ORIGIN asset's native
  // decimals, NOT micro-6 — confirmed by uusdc=6 / uinj=18 / ueth=18 — so these must be
  // hardcoded here, never left to the si-prefix heuristic (which would read them all as 6).
  uinj: { label: 'INJ', name: 'Injective', decimals: 18, logo: `${REG}/injective/images/inj.png` },
  ueth: { label: 'ETH', name: 'Ethereum', decimals: 18, logo: `${REG}/_non-cosmos/ethereum/images/eth-white.svg` },
  ubtc: { label: 'BTC', name: 'Bitcoin', decimals: 8, logo: `${REG}/_non-cosmos/bitcoin/images/btc.png` },
  upaxg: { label: 'PAXG', name: 'Pax Gold', decimals: 18, logo: `${REG}/_non-cosmos/ethereum/images/paxg.png` },
  untrn: { label: 'NTRN', name: 'Neutron', decimals: 6, logo: `${REG}/neutron/images/ntrn.png` },
  adydx: { label: 'DYDX', name: 'dYdX', decimals: 18, logo: `${REG}/dydx/images/dydx.png` },
  uakt: { label: 'AKT', name: 'Akash', decimals: 6, logo: `${REG}/akash/images/akt.png` },
  ustrd: { label: 'STRD', name: 'Stride', decimals: 6, logo: `${REG}/stride/images/strd.png` },
  uzeph: { label: 'ZEPH', name: 'Zephyr', decimals: 12, logo: '' },  // privacy coin (12dp atomic), delivered off-chain to a Zephyr address
  utia: { label: 'TIA', name: 'Celestia', decimals: 6, logo: `${REG}/celestia/images/celestia.png` },
  ulava: { label: 'LAVA', name: 'Lava', decimals: 6, logo: `${REG}/lava/images/lava.png` },
  uaxl: { label: 'AXL', name: 'Axelar', decimals: 6, logo: `${REG}/axelar/images/axl.png` },
};

// ibc/<hash> -> base denom, verified against infra denom_traces (stable mainnet).
// Extend as new vouchers are admitted — or resolve dynamically (see note below).
const IBC_TO_BASE: Record<string, string> = {
  'ibc/C4CFF46FD6DE35CA4CF4CE031E643C8FDC9BA4B99AE598E9B0ED98FE3A2319F9': 'uatom',
  'ibc/13B2C536BB057AC79D5616B8EA1B9540EC1F2170718CAFF6F0083C966FFFED0B': 'uosmo',
  'ibc/6490A7EAB61059BFC1CDDEB05917DD70BDF3A611654162A1A47DB930D40D8AF4': 'uusdc',
  'ibc/A784046C156E7C7D7BA7C996A8B4811306A7190DBCAFBDD3625CA9413CD60731': 'adydx',
  // Core (quad-testnet-1) vouchers — different channels, so different hashes than Infra's.
  'ibc/27394FB092D2ECCD56123C74F36E4C1F926001CEADA9CA97EA622B25F41E5EB2': 'uatom', // ch-0
  'ibc/1480B8FD20AD5FCAE81EA87584D269547DD4D436843C1D20F15E00EB64743EF4': 'uakt', // ch-1
  'ibc/64FA16099B90915C5A5DE0FE7AB4E52535D76EA2107DA68143B99B0BEB567791': 'ustrd', // ch-2
  'ibc/BF28D9C17E0306B194D50F51C3B2590BEAD15E04E03ADD34C3A26E62D85C9676': 'utia', // ch-3
};

// Display meta (label/decimals/logo) for a bare base denom, e.g. 'uusdc' -> USDC + its logo.
// undefined when the denom isn't a known token. Used where there's no ChainConfig in scope
// (e.g. the ERC20 token chips on the host-vault cards).
export function tokenMeta(denom: string): DisplayDenom | undefined {
  return TICKERS[denom];
}

export function displayDenom(chain: ChainConfig, denom: string): DisplayDenom {
  // the chain's own token (no registry logo -> fallback avatar)
  if (denom === chain.denom) return { label: chain.displayDenom, decimals: chain.decimals, name: chain.name };

  // a known IBC voucher -> its base ticker + logo
  const base = IBC_TO_BASE[denom];
  if (base && TICKERS[base]) return TICKERS[base];

  // a bare base denom we know
  if (TICKERS[denom]) return TICKERS[denom];

  // unknown: a clean fallback, never a raw 64-char hash
  // (TODO: resolve unmapped ibc/<hash> dynamically via the chain's denom_traces
  //  endpoint -> base_denom -> TICKERS, so every voucher auto-names itself.)
  if (denom.startsWith('ibc/')) return { label: 'IBC token', decimals: 0 };
  return { label: denom.replace(/^u/, '').toUpperCase(), decimals: 0 };
}

// The PRICEABLE base denom for an on-chain coin (the key pricing.getAssetPrice uses): the chain's own
// native denom, a known ibc voucher's base, or the bare denom as-is. Pairs with displayDenom() for
// decimals/label. Used by the portfolio roll-up to value each holding.
export function baseDenomFor(chain: ChainConfig, denom: string): string {
  if (denom === chain.denom) return chain.denom;
  return IBC_TO_BASE[denom] ?? denom;
}

// True ONLY when this denom's decimals come from a TRUSTED source — the chain's
// own native denom, or a hand-mapped voucher with hardcoded decimals. A denom whose
// decimals were resolved over the network (denom_traces -> siDecimals heuristic) is
// NOT trusted: a malicious/MitM REST could return a base_denom whose si-prefix
// implies the wrong exponent (e.g. 'a…' => 18), and signing an amount with wrong
// decimals corrupts the magnitude by 10^N. The send path must refuse such denoms.
export function isTrustedDecimals(chain: ChainConfig, denom: string): boolean {
  if (denom === chain.denom) return true;
  const mapped = IBC_TO_BASE[denom];
  if (mapped && TICKERS[mapped]) return true;
  if (TICKERS[denom]) return true;
  return false;
}

// Known IBC vouchers as a flat reference (ticker + raw denom), for the wallet's
// Advanced "raw denoms" view. Derived from the maps above — single source.
export const KNOWN_VOUCHERS: { ticker: string; denom: string }[] = Object.entries(IBC_TO_BASE).map(
  ([denom, base]) => ({ ticker: TICKERS[base]?.label ?? base.toUpperCase(), denom }),
);

// ---- dynamic resolution of unmapped ibc/<hash> vouchers ----
//
// For a voucher we haven't hand-mapped, ask the chain's transfer module to resolve
// the hash to its base denom, then name it like any other. Results are cached, so
// each hash is fetched at most once. New vouchers name (and logo) themselves — no
// edit to this file required.

const traceCache = new Map<string, DisplayDenom>();
const inflight = new Map<string, Promise<DisplayDenom>>();

function siDecimals(base: string): number {
  if (base.startsWith('a')) return 18; // atto
  if (base.startsWith('p')) return 12; // pico
  if (base.startsWith('n')) return 9; // nano
  if (base.startsWith('u')) return 6; // micro
  return 6;
}

// Turn a base denom into a display: exact if we know the asset, best-effort otherwise.
function baseToDisplay(base: string): DisplayDenom {
  if (TICKERS[base]) return TICKERS[base];
  const stripped = base.replace(/^[unpa]/, '');
  const label = (stripped.length >= 2 ? stripped : base).toUpperCase();
  return { label, decimals: siDecimals(base) };
}

interface DenomTraceResponse {
  denom_trace?: { path?: string; base_denom?: string };
}

function joinRest(rest: string, path: string): string {
  return `${rest.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

async function fetchTrace(rest: string, denom: string): Promise<DisplayDenom> {
  const hash = denom.slice('ibc/'.length);
  const data = await readCached<DenomTraceResponse>(`denom-trace:${rest}:${hash}`, 300_000, async () => {
    const res = await fetch(joinRest(rest, `/ibc/apps/transfer/v1/denom_traces/${hash}`));
    if (!res.ok) throw new Error(`${res.status}`);
    return (await res.json()) as DenomTraceResponse;
  });
  const base = data.denom_trace?.base_denom;
  if (!base) throw new Error('no base_denom');
  return baseToDisplay(base);
}

function resolveTrace(rest: string, denom: string): Promise<DisplayDenom> {
  const cached = traceCache.get(denom);
  if (cached) return Promise.resolve(cached);
  const existing = inflight.get(denom);
  if (existing) return existing;
  const p = fetchTrace(rest, denom)
    .then((d) => {
      traceCache.set(denom, d);
      inflight.delete(denom);
      return d;
    })
    .catch((e) => {
      inflight.delete(denom);
      throw e;
    });
  inflight.set(denom, p);
  return p;
}

// Synchronously-known display (native, hand-mapped voucher, bare base, or a cached
// trace), or undefined when an ibc/<hash> needs an async lookup.
function knownDisplay(chain: ChainConfig, denom: string): DisplayDenom | undefined {
  if (denom === chain.denom) return { label: chain.displayDenom, decimals: chain.decimals, name: chain.name };
  const mapped = IBC_TO_BASE[denom];
  if (mapped && TICKERS[mapped]) return TICKERS[mapped];
  if (TICKERS[denom]) return TICKERS[denom];
  return traceCache.get(denom);
}

// Resolve any denom to a display, fetching the IBC trace for unmapped ibc/<hash>
// vouchers (cached → one lookup per hash). Known denoms resolve with no network.
export function useResolvedDenom(chain: ChainConfig, denom: string): DisplayDenom {
  const [display, setDisplay] = useState<DisplayDenom>(() => knownDisplay(chain, denom) ?? { label: '…', decimals: 0 });

  useEffect(() => {
    const known = knownDisplay(chain, denom);
    if (known) {
      setDisplay(known);
      return;
    }
    if (!denom.startsWith('ibc/') || !chain.rest) {
      setDisplay({ label: denom.replace(/^u/, '').toUpperCase(), decimals: 0 });
      return;
    }
    let cancelled = false;
    setDisplay({ label: 'resolving…', decimals: 0 });
    resolveTrace(chain.rest, denom)
      .then((d) => {
        if (!cancelled) setDisplay(d);
      })
      .catch(() => {
        if (!cancelled) setDisplay({ label: 'IBC token', decimals: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [chain.denom, chain.displayDenom, chain.decimals, chain.rest, denom]);

  return display;
}

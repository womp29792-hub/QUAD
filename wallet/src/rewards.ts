// Cross-chain reward basket — aggregate pending staking rewards across the live
// stack into one in-kind basket, and fold sub-threshold dust out of the way.
//
// In-kind is deliberate: the basket shows the actual assets you will receive
// (ATOM, OSMO, TIA…), never a USD roll-up. Yield in this stack is multi-denom by
// design and the wallet must not flatten it into one fiat number. Distribution
// rewards arrive as DecCoins already floored to whole base units upstream; what
// remains "dust" is a real but tiny whole-denom amount (a few micro-units of a
// token) that would otherwise spam the rewards surface with noise.

import { useEffect, useState } from 'react';
import { CHAINS, type ChainConfig } from './chains';
import { addressForChain, type Coin } from './useBalances';
import { displayDenom, type DisplayDenom } from './denoms';
import { readCached } from './queryCache';

const LIVE = CHAINS.filter((c) => c.queryMode === 'rest-bank');

// A reward is "dust" when it is worth less than this fraction of one whole token —
// real enough to sit on-chain, too small to deserve its own line. Surfaced to the
// UI so the threshold the user sees and the one we fold by are the same number.
export const DUST_FRACTION = 0.001;

// 0.001 of a whole unit in base units, never below 1 (so 0-decimal/unknown denoms
// still show rather than being silently swallowed).
export function dustThreshold(decimals: number): bigint {
  const d = decimals - 3; // log10(0.001) = -3
  return d <= 0 ? 1n : 10n ** BigInt(d);
}

export function isDust(amount: string, decimals: number): boolean {
  try {
    return BigInt(amount) < dustThreshold(decimals);
  } catch {
    return true;
  }
}

export interface FoldedRewards {
  shown: Coin[]; // above-dust coins, original order preserved
  dustCount: number; // how many denoms were folded away as dust
}

// Split a chain's reward coins into shown vs dust, using each denom's display decimals.
export function foldDust(chain: ChainConfig, coins: Coin[]): FoldedRewards {
  const shown: Coin[] = [];
  let dustCount = 0;
  for (const c of coins) {
    const dec = displayDenom(chain, c.denom).decimals;
    if (isDust(c.amount, dec)) dustCount++;
    else shown.push(c);
  }
  return { shown, dustCount };
}

export interface BasketItem {
  key: string; // aggregation key (label + decimals)
  display: DisplayDenom;
  amount: bigint; // summed base units across chains
  chains: string[]; // chain names contributing this asset
}

export interface RewardBasketState {
  loading: boolean;
  items: BasketItem[]; // above-dust, one row per asset
  dustCount: number; // distinct (chain, denom) dust entries folded out
  hasAny: boolean; // any reward at all — dust or not
}

interface RawRewardsResp {
  total?: { denom?: string; amount?: string }[];
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

function floorDec(amount?: string): string {
  if (!amount) return '0';
  const whole = amount.split('.')[0];
  return whole && /^\d+$/.test(whole) ? whole : '0';
}

const EMPTY: RewardBasketState = { loading: false, items: [], dustCount: 0, hasAny: false };

// Aggregate pending rewards across every live chain into one in-kind basket.
// Shares the per-chain `rewards:<rest>:<addr>:<tok>` cache keys with useStaking,
// so opening the Rewards page issues each chain's rewards fetch at most once.
export function useRewardBasket(account: string, refreshTok = ''): RewardBasketState {
  const [state, setState] = useState<RewardBasketState>(EMPTY);

  useEffect(() => {
    const acct = account.trim();
    if (!acct) {
      setState(EMPTY);
      return;
    }
    let cancelled = false;
    setState({ ...EMPTY, loading: true });

    (async () => {
      const targets = LIVE.map((chain) => {
        let address = '';
        try {
          address = addressForChain(acct, chain.prefix);
        } catch {
          address = '';
        }
        return { chain, address };
      }).filter((t) => t.address && t.chain.rest);

      const results = await Promise.allSettled(
        targets.map((t) =>
          readCached<RawRewardsResp>(
            `rewards:${t.chain.rest}:${t.address}:${refreshTok}`,
            12_000,
            () =>
              getJson<RawRewardsResp>(
                joinUrl(t.chain.rest as string, `/cosmos/distribution/v1beta1/delegators/${t.address}/rewards`),
              ),
          ),
        ),
      );
      if (cancelled) return;

      const byKey = new Map<string, BasketItem>();
      let dustCount = 0;
      results.forEach((r, i) => {
        if (r.status !== 'fulfilled') return; // a chain without the rewards query just doesn't contribute
        const chain = targets[i].chain;
        for (const c of r.value.total ?? []) {
          const denom = c.denom ?? '';
          const amount = BigInt(floorDec(c.amount));
          if (!denom || amount <= 0n) continue;
          const display = displayDenom(chain, denom);
          if (isDust(amount.toString(), display.decimals)) {
            dustCount++;
            continue;
          }
          const key = `${display.label}:${display.decimals}`;
          const existing = byKey.get(key);
          if (existing) {
            existing.amount += amount;
            if (!existing.chains.includes(chain.name)) existing.chains.push(chain.name);
          } else {
            byKey.set(key, { key, display, amount, chains: [chain.name] });
          }
        }
      });

      const items = [...byKey.values()].sort(
        (a, b) => b.chains.length - a.chains.length || a.display.label.localeCompare(b.display.label),
      );
      setState({ loading: false, items, dustCount, hasAny: items.length > 0 || dustCount > 0 });
    })();

    return () => {
      cancelled = true;
    };
  }, [account, refreshTok]);

  return state;
}

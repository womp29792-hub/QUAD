// Reward UI shared by both the phrase-signing (Rewards) and vault-signing
// (NativeRewards) pages: a single in-kind reward chip, a dust-folding chip group,
// and the cross-chain reward basket that sits atop the page.
//
// The basket answers one question plainly — "what will I receive if I claim
// everything, right now, as assets?" — and never as a USD number.

import { CHAINS, type ChainConfig } from './chains';
import { formatAmount, type Coin } from './useBalances';
import { useResolvedDenom } from './denoms';
import { DUST_FRACTION, foldDust, useRewardBasket, type BasketItem } from './rewards';

const LIVE = CHAINS.filter((c) => c.queryMode === 'rest-bank');

export function RewardCoin({ chain, coin }: { chain: ChainConfig; coin: Coin }) {
  const d = useResolvedDenom(chain, coin.denom);
  return (
    <span className="reward-chip">
      {formatAmount(coin.amount, d.decimals)} {d.label}
    </span>
  );
}

// A chain's reward coins, with dust folded into a single muted "+N dust" chip so a
// handful of meaningful rewards aren't buried in micro-unit noise.
export function RewardChips({ chain, coins }: { chain: ChainConfig; coins: Coin[] }) {
  const { shown, dustCount } = foldDust(chain, coins);
  if (shown.length === 0 && dustCount === 0) return <span className="muted">none</span>;
  return (
    <span className="reward-chips">
      {shown.map((c) => (
        <RewardCoin key={c.denom} chain={chain} coin={c} />
      ))}
      {dustCount > 0 && (
        <span className="reward-chip reward-dust" title={`${dustCount} reward denom(s) below ${DUST_FRACTION} of a whole token`}>
          +{dustCount} dust
        </span>
      )}
    </span>
  );
}

function BasketChip({ item }: { item: BasketItem }) {
  const d = item.display;
  return (
    <div className="basket-chip" title={`accruing on ${item.chains.join(', ')}`}>
      {d.logo ? (
        <img className="basket-logo" src={d.logo} alt="" loading="lazy" />
      ) : (
        <span className="basket-logo basket-logo-fallback">{d.label.slice(0, 1)}</span>
      )}
      <span className="basket-amt">{formatAmount(item.amount.toString(), d.decimals)}</span>
      <span className="basket-denom">{d.label}</span>
    </div>
  );
}

// Cross-chain in-kind reward basket. Renders nothing until there is at least one
// reward (dust or not) — it must not add an empty box to a fresh account.
export function RewardBasket({ account, refreshTok }: { account: string; refreshTok?: string }) {
  const b = useRewardBasket(account, refreshTok ?? '');
  if (!account || (!b.loading && !b.hasAny)) return null;

  return (
    <div className="basket">
      <div className="basket-head">
        <span>Pending reward basket</span>
        <span className="basket-inkind" title="Shown as the assets you'll receive — never a USD estimate. Live chains only.">
          in-kind · {LIVE.length} chains
        </span>
      </div>

      {b.loading ? (
        <div className="muted">tallying rewards…</div>
      ) : b.items.length > 0 ? (
        <div className="basket-chips">
          {b.items.map((it) => (
            <BasketChip key={it.key} item={it} />
          ))}
        </div>
      ) : (
        <div className="muted">Only dust so far — nothing claim-worthy yet.</div>
      )}

      {b.dustCount > 0 && (
        <div className="basket-dust">
          +{b.dustCount} dust reward{b.dustCount === 1 ? '' : 's'} below {DUST_FRACTION} of a token, folded out
        </div>
      )}
    </div>
  );
}

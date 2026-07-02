import { CHAINS, type ChainConfig } from './chains';
import { formatAmount } from './useBalances';
import { useValidators, type Validator } from './validators';

function powerPct(tokens: string, total: number): string {
  if (!total) return '—';
  const pct = (Number(tokens || '0') / total) * 100;
  return pct >= 0.1 ? `${pct.toFixed(1)}%` : '<0.1%';
}

function ValidatorRow({ v, total, chain }: { v: Validator; total: number; chain: ChainConfig }) {
  const inactive = !v.bonded || v.jailed;
  return (
    <div className={`val-row ${inactive ? 'val-inactive' : ''}`}>
      <div className="val-id">
        <span className="val-moniker" title={v.operator}>{v.moniker}</span>
        {v.jailed && <span className="val-tag val-tag-jailed">jailed</span>}
        {!v.bonded && !v.jailed && <span className="val-tag">inactive</span>}
      </div>
      <div className="val-meta">
        <span className="val-power" title={`${formatAmount(v.tokens, chain.decimals)} ${chain.displayDenom}`}>
          {powerPct(v.tokens, total)}
        </span>
        <span className="val-comm">{(v.commission * 100).toFixed(0)}% comm</span>
      </div>
    </div>
  );
}

function ValidatorSection({ chain }: { chain: ChainConfig }) {
  const s = useValidators(chain);
  const isLive = chain.queryMode === 'rest-bank';
  const active = s.validators.filter((v) => v.bonded && !v.jailed).length;

  return (
    <div className="card" style={{ borderTopColor: chain.accent }}>
      <div className="card-head">
        <div>
          <span className="chain-name">{chain.name}</span>
          <div className="economy">{chain.economy}</div>
        </div>
        <span className={`status status-${chain.status}`}>{chain.statusLabel}</span>
      </div>

      {!isLive ? (
        <div className="field-empty">Not available yet</div>
      ) : s.loading ? (
        <div className="muted">loading validators…</div>
      ) : s.error ? (
        <div className="err" title={s.error}>cannot reach chain</div>
      ) : s.validators.length === 0 ? (
        <div className="muted">no validators reported</div>
      ) : (
        <>
          <div className="val-summary">
            {active} active · {s.validators.length} total
          </div>
          <div className="val-list">
            {s.validators.map((v) => (
              <ValidatorRow key={v.operator} v={v} total={s.totalBonded} chain={chain} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function ValidatorsPage() {
  return (
    <>
      <p className="page-intro">
        Who secures each chain — a read-only directory. Staking actions come later; it's keyless for now.
      </p>
      <div className="grid">
        {CHAINS.map((c) => (
          <ValidatorSection key={c.id} chain={c} />
        ))}
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { CHAINS, type ChainConfig } from './chains';
import { addressForChain, formatAmount } from './useBalances';
import { useResolvedDenom } from './denoms';
import { useBridgeDeliveryHistory, useTxHistory, type TxRow } from './history';

const LIVE = CHAINS.filter((c) => c.queryMode === 'rest-bank');

function shortAddr(s: string): string {
  return s.length <= 16 ? s : `${s.slice(0, 9)}…${s.slice(-5)}`;
}

function relTime(ts?: string): string {
  if (!ts) return '';
  const then = Date.parse(ts);
  if (Number.isNaN(then)) return '';
  const s = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function HistoryRow({ chain, row }: { chain: ChainConfig; row: TxRow }) {
  const d = useResolvedDenom(chain, row.denom);
  const isSwap = row.kind === 'swap'; // outgoing QUAD swap (core)
  const isDeliv = row.kind === 'delivery'; // incoming target credit on the bridge
  const sign = row.direction === 'out' ? '−' : row.direction === 'in' ? '+' : '';
  const arrow = isSwap || isDeliv ? '⇄' : row.direction === 'out' ? '↑' : row.direction === 'in' ? '↓' : '⟳';
  const party = isDeliv
    ? `swap fill · ${row.targetAsset || '?'}`
    : isSwap
      ? `swap → ${row.targetAsset || '?'} · to ${shortAddr(row.counterparty ?? '')}`
      : `${row.direction === 'out' ? 'to ' : row.direction === 'in' ? 'from ' : 'self '}${shortAddr(row.counterparty ?? '')}`;
  return (
    <div className={`hist-row hist-${row.direction}${isSwap || isDeliv ? ' hist-swap' : ''}`}>
      <span className={`hist-dir hist-dir-${row.direction}`}>{arrow}</span>
      <span className="hist-mid">
        <span className="hist-party" title={row.counterparty || row.hash}>
          {party}
        </span>
        <span className="hist-meta">
          {row.height > 0 ? `block ${row.height.toLocaleString()}` : ''}
          {relTime(row.timestamp) ? `${row.height > 0 ? ' · ' : ''}${relTime(row.timestamp)}` : ''}
          {!row.success && <span className="hist-fail"> · failed</span>}
        </span>
      </span>
      <span className={`hist-amt hist-amt-${row.direction}`}>
        {sign}
        {formatAmount(row.amount, d.decimals)} <span className="hist-denom">{d.label}</span>
      </span>
    </div>
  );
}

export function HistoryModal({
  account,
  initialChain,
  onClose,
}: {
  account: string;
  initialChain: ChainConfig;
  onClose: () => void;
}) {
  const [chain, setChain] = useState<ChainConfig>(
    LIVE.some((c) => c.id === initialChain.id) ? initialChain : LIVE[0] ?? initialChain,
  );
  const [tok, setTok] = useState(0);

  let address = '';
  try {
    address = addressForChain(account, chain.prefix);
  } catch {
    address = '';
  }
  const txH = useTxHistory(chain, address, String(tok));
  const delivH = useBridgeDeliveryHistory(chain, address, String(tok));
  const h = chain.deliveryHistory ? delivH : txH;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>History</h3>
          <button className="modal-close" onClick={onClose} aria-label="close">
            ×
          </button>
        </div>
        <div className="send-sub">Transfers &amp; swaps for this account, newest first.</div>

        <div className="chain-choose">
          {LIVE.map((c) => (
            <button
              key={c.id}
              className={`chip ${c.id === chain.id ? 'chip-on' : ''}`}
              style={c.id === chain.id ? { borderColor: c.accent, color: c.accent } : undefined}
              onClick={() => setChain(c)}
            >
              {c.name}
            </button>
          ))}
          <button className="chip" onClick={() => setTok((n) => n + 1)} title="refresh">
            ↻
          </button>
        </div>

        {h.loading ? (
          <div className="muted hist-status">loading…</div>
        ) : h.unsupported ? (
          <div className="field-empty">
            {chain.name} is a read-only transport surface with a custom account ledger — it has no
            bank-transfer history to show here.
          </div>
        ) : h.error ? (
          <div className="send-result send-err">
            <span>{h.error}</span>
          </div>
        ) : h.rows.length === 0 ? (
          <div className="field-empty">No transactions found for this account.</div>
        ) : (
          <div className="hist-list">
            {h.rows.map((r) => (
              <HistoryRow key={r.hash} chain={chain} row={r} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

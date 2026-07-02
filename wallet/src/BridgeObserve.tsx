import { useEffect, useState } from 'react';
import { formatAmount } from './useBalances';
import {
  getInventoryTruth,
  getOwnerVaultPool,
  ownerVaultView,
  type InventoryTruth,
  type OwnerVaultView,
} from './bridge';

// The live mainnet USDC owner-vault key (the segment after the owner). One vault for
// now; this becomes discovery as more land. READ-ONLY: Bridge is service-only, so the
// wallet only ever OBSERVES these — it never moves them.
const MAINNET_USDC_VAULT = 'ethereum-mainnet/erc20-owner-vault/ethereum-mainnet/usdc/quad/x-bridge';

const ASSET_DECIMALS: Record<string, number> = { uusdc: 6, ueth: 18 };

function ellipsis(s: string, head = 10, tail = 8): string {
  return s.length <= head + tail + 1 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`;
}

// A small honest badge: blue when the invariant holds, red when it doesn't.
function Flag({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span
      style={{
        fontSize: '0.72rem',
        padding: '2px 8px',
        borderRadius: 999,
        marginRight: 6,
        whiteSpace: 'nowrap',
        background: ok ? 'rgba(58,160,255,0.12)' : 'rgba(255,99,99,0.16)',
        color: ok ? '#3aa0ff' : '#ff6363',
        border: `1px solid ${ok ? 'rgba(58,160,255,0.4)' : 'rgba(255,99,99,0.5)'}`,
      }}
    >
      {children}
    </span>
  );
}

export function BridgeObserve() {
  const [view, setView] = useState<OwnerVaultView | null>(null);
  const [inv, setInv] = useState<InventoryTruth | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'empty'>('loading');
  const [tok, setTok] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    Promise.all([
      getOwnerVaultPool('quad', MAINNET_USDC_VAULT),
      getInventoryTruth('ethereum-mainnet', 'usdc'),
    ])
      .then(([rec, inventory]) => {
        if (cancelled) return;
        setInv(inventory);
        if (rec) {
          setView(ownerVaultView(rec));
          setState('ready');
        } else {
          setState('empty');
        }
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [tok]);

  const decimals = view ? (ASSET_DECIMALS[view.assetDenom] ?? 6) : 6;
  const ticker =
    view?.assetDenom === 'uusdc'
      ? 'USDC'
      : (view?.assetDenom?.replace(/^u/, '').toUpperCase() ?? '');

  return (
    <div className="card" style={{ borderTopColor: '#3aa0ff' }}>
      <div className="card-head">
        <div>
          <span className="chain-name">Bridge · native acquisitions</span>
          <div className="economy">observe-only — host-native custody at the border</div>
        </div>
        <button className="btn" onClick={() => setTok((n) => n + 1)} aria-label="refresh">
          ↻
        </button>
      </div>

      {state === 'loading' && <div className="muted">reading bridge surfaces…</div>}
      {state === 'error' && <div className="err">cannot reach bridge</div>}
      {state === 'empty' && <div className="field-empty">No owner-vault record yet.</div>}

      {state === 'ready' && view && (
        <>
          <div className="field">
            <div className="field-label">Verified — {view.ownerChainId} owner vault</div>
            <div className="balance">
              <span className="amount" style={{ color: '#3aa0ff' }}>
                {formatAmount(view.verifiedBaseUnits, decimals)}
              </span>
              <span className="symbol">{ticker}</span>
            </div>
            <div className="muted">
              finalized at host block {view.finalizedHeight.toLocaleString()} — value not yet past the host
              finality gate is intentionally excluded here
            </div>
          </div>

          <div className="field">
            <div className="field-label">Host vault — {view.hostId}</div>
            <div className="field-addr" title={view.hostVaultAddress}>{ellipsis(view.hostVaultAddress)}</div>
          </div>

          {view.proof.snapshotTx && (
            <div className="field">
              <div className="field-label">On-chain proof — ETH block {view.proof.block ?? '?'}</div>
              <dl className="adv-rows" style={{ fontSize: '0.74rem' }}>
                <div>
                  <dt>snapshot</dt>
                  <dd className="mono" title={view.proof.snapshotTx}>{ellipsis(view.proof.snapshotTx, 8, 6)}</dd>
                </div>
                {view.proof.payoutTx && (
                  <div>
                    <dt>payout</dt>
                    <dd className="mono" title={view.proof.payoutTx}>{ellipsis(view.proof.payoutTx, 8, 6)}</dd>
                  </div>
                )}
                {view.proof.intakeTx && (
                  <div>
                    <dt>intake</dt>
                    <dd className="mono" title={view.proof.intakeTx}>{ellipsis(view.proof.intakeTx, 8, 6)}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {view.slices.length > 0 && (
            <div className="field">
              <div className="field-label">Slices</div>
              <dl className="adv-rows">
                {view.slices.map((s) => (
                  <div key={s.slice_id}>
                    <dt className="mono" title={s.slice_id}>
                      {s.slice_id.replace('exchange_conversion:', 'conv ').replace(':quad:slice:', ' · slice ')}
                    </dt>
                    <dd>{formatAmount(s.available_amount, decimals)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div style={{ margin: '8px 0', display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <Flag ok={view.hostSideNative}>host-side native</Flag>
            <Flag ok={!view.isWrapperMint}>{view.isWrapperMint ? 'WRAPPER MINT' : 'no wrapper'}</Flag>
            <Flag ok={!view.custodyByBridge}>{view.custodyByBridge ? 'BRIDGE CUSTODY' : 'no bridge custody'}</Flag>
            <Flag ok={view.serviceOnly}>service-only</Flag>
          </div>

          {inv && (
            <div className="muted">
              source pool:{' '}
              {inv.available_inventory_wei === '0'
                ? 'empty (drained fulfilling buys)'
                : `${inv.available_inventory_wei} available`}{' '}
              · {inv.liquidity_status}
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CHAINS, type ChainConfig } from './chains';
import { addressForChain, formatAmount, isValidAccountAddress, useChainBalances } from './useBalances';
import { KNOWN_VOUCHERS, displayDenom } from './denoms';
import { ValidatorsPage } from './Validators';
import { HistoryModal } from './History';
import { BridgeObserve } from './BridgeObserve';
import { RewardBasket } from './RewardBasket';

function middleEllipsis(s: string, head = 10, tail = 6): string {
  return s.length <= head + tail + 1 ? s : `${s.slice(0, head)}…${s.slice(-tail)}`;
}

function accountHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

function formatRelative(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 3) return 'now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

function TokenIcon({ label, logo, color }: { label: string; logo?: string; color?: string }) {
  const [broken, setBroken] = useState(false);
  if (logo && !broken) {
    return <img className="token-icon" src={logo} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  return (
    <span className="token-icon token-fallback" style={{ background: color ?? '#2b3042' }}>
      {label.slice(0, 1)}
    </span>
  );
}

function ChainCard({
  chain,
  input,
  globalTok,
  onReceive,
  onHistory,
}: {
  chain: ChainConfig;
  input: string;
  globalTok: number;
  onReceive: (chain: ChainConfig) => void;
  onHistory: (chain: ChainConfig) => void;
}) {
  const [localTok, setLocalTok] = useState(0);
  const b = useChainBalances(chain, input, `${globalTok}.${localTok}`);
  const native = b.coins.find((c) => c.denom === chain.denom);
  const others = b.coins.filter((c) => c.denom !== chain.denom);
  const isLive = chain.queryMode === 'rest-bank';

  return (
    <div className="card" style={{ borderTopColor: chain.accent }}>
      <div className="card-head">
        <div>
          <span className="chain-name">{chain.name}</span>
          <div className="economy">{chain.economy}</div>
        </div>
        <span className={`status status-${chain.status}`}>{chain.statusLabel}</span>
      </div>

      <div className="field">
        <div className="field-label">Balance</div>
        {b.error ? (
          <div className="err" title={b.error}>
            cannot reach chain
            <div className="err-detail">{b.error}</div>
          </div>
        ) : !isLive ? (
          <div className="field-empty">Not available yet</div>
        ) : b.loading ? (
          <div className="muted">loading…</div>
        ) : (
          <>
            <div className="balance">
              <TokenIcon label={chain.displayDenom} logo={chain.logo} color={chain.accent} />
              <span className="amount" style={{ color: chain.accent }}>
                {native ? formatAmount(native.amount, chain.decimals) : '0'}
              </span>
              <span className="symbol">{chain.displayDenom}</span>
            </div>
            {others.length > 0 && (
              <div className="others">
                {others.map((c) => {
                  const d = displayDenom(chain, c.denom);
                  return (
                    <div key={c.denom} className="other-coin">
                      <span className="other-left">
                        <TokenIcon label={d.label} logo={d.logo} />
                        <span className="other-denom">{d.label}</span>
                      </span>
                      <span className="other-amt">{formatAmount(c.amount, d.decimals)}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {b.coins.length === 0 && (
              <div className="field-empty">
                Chain reached. No bank balance returned for this account.
              </div>
            )}
          </>
        )}
      </div>

      {b.address && (
        <div className="field">
          <div className="field-label">Receive address</div>
          <div className="field-addr" title={b.address}>{middleEllipsis(b.address, 12, 8)}</div>
        </div>
      )}

      {b.address && (
        <div className="btn-row">
          <button className="btn" onClick={() => onReceive(chain)}>Receive</button>
          {isLive && chain.explorerAccount && (
            <a
              className="btn"
              href={chain.explorerAccount.replace('{address}', b.address)}
              target="_blank"
              rel="noreferrer"
            >
              Open explorer
            </a>
          )}
          {isLive && <button className="btn" onClick={() => onHistory(chain)}>History</button>}
          {isLive && <button className="btn" onClick={() => setLocalTok((n) => n + 1)}>Refresh</button>}
        </div>
      )}

      {isLive && !b.loading && !b.error && b.height != null && (
        <div className="height">block {b.height.toLocaleString()}</div>
      )}
    </div>
  );
}

function ReceiveModal({ account, initialChain, onClose }: { account: string; initialChain: ChainConfig; onClose: () => void }) {
  const [chain, setChain] = useState<ChainConfig>(initialChain);
  const [copied, setCopied] = useState(false);
  const address = addressForChain(account, chain.prefix);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = () => {
    void navigator.clipboard?.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Receive</h3>
          <button className="modal-close" onClick={onClose} aria-label="close">
            ×
          </button>
        </div>

        <div className="modal-label">Choose chain</div>
        <div className="chain-choose">
          {CHAINS.map((c) => (
            <button
              key={c.id}
              className={`chip ${c.id === chain.id ? 'chip-on' : ''}`}
              style={c.id === chain.id ? { borderColor: c.accent, color: c.accent } : undefined}
              onClick={() => {
                setChain(c);
                setCopied(false);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="receive-qr">
          <QRCodeSVG value={address} size={180} bgColor="transparent" fgColor="#e7e9f0" level="M" />
        </div>

        <div className="receive-addr-full">{address}</div>

        <button className="btn receive-copy" onClick={copy}>
          {copied ? 'Copied' : 'Copy address'}
        </button>
      </div>
    </div>
  );
}

// v1 opens on the QUAD Treasury (the x/treasury module account) so the public viewer shows
// real, live protocol holdings instead of an empty box. Paste any address to view another account.
const PRELOAD_ACCOUNT = 'quad1vmafl8f3s6uuzwnxkqz0eza47v6ecn0tnq6mc2';
const PRELOAD_LABEL = 'QUAD Treasury';

function WalletPage() {
  const [input, setInput] = useState('');
  const typed = input.trim();
  const usingDefault = typed.length === 0;
  // Empty box -> default to the Treasury; typing views any other account.
  const account = usingDefault ? PRELOAD_ACCOUNT : typed;
  const valid = isValidAccountAddress(account);
  // Same account bytes across prefixes -> stable avatar: derive hue from a canonical form.
  const canonical = valid ? addressForChain(account, 'quad') : account;

  const [globalTok, setGlobalTok] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [receiveChain, setReceiveChain] = useState<ChainConfig | null>(null);
  const [historyChain, setHistoryChain] = useState<ChainConfig | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const refresh = () => {
    setGlobalTok((k) => k + 1);
    setRefreshedAt(Date.now());
  };

  const liveCount = CHAINS.filter((c) => c.queryMode === 'rest-bank').length;
  const addressOnly = CHAINS.length - liveCount;

  return (
    <>
      {usingDefault && (
        <div className="hero">
          <h2 className="hero-title">QUAD Treasury — live</h2>
          <p className="hero-sub">
            The protocol treasury's holdings across QUAD, Infra, Bridge, and Liquid — read-only, live from chain.
            Paste any address below to view another account.
          </p>
        </div>
      )}

      <div className="addr-bar">
        <input
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          placeholder="paste any QUAD stack address to view another account"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {input && (
          <button className="clear" onClick={() => setInput('')} title="Back to the Treasury">
            treasury
          </button>
        )}
      </div>

      {!valid ? (
        <div className="empty-panel invalid">
          That doesn't look like a valid address yet — check the prefix and characters.
        </div>
      ) : (
        <>
          <div className="summary">
            <div className="summary-head">
              <span
                className="summary-avatar"
                style={{ background: `hsl(${accountHue(canonical)} 52% 45%)` }}
              />
              <div className="summary-title">
                <div className="summary-h">{usingDefault ? PRELOAD_LABEL : 'Account loaded'}</div>
                <div className="summary-sub">{usingDefault ? 'protocol treasury — live across the stack' : 'one account across the stack'}</div>
              </div>
              <div className="summary-actions">
                <button className="btn" onClick={() => setReceiveChain(CHAINS[0])}>Receive</button>
                <button className="btn" onClick={refresh}>↻ Refresh</button>
              </div>
            </div>
            <dl className="summary-rows">
              <div>
                <dt>{usingDefault ? 'Treasury address' : 'Source address'}</dt>
                <dd className="mono">{middleEllipsis(account, 14, 8)}</dd>
              </div>
              <div>
                <dt>Account bytes</dt>
                <dd>same account across current prefixes</dd>
              </div>
              <div>
                <dt>Chains checked</dt>
                <dd>{liveCount} live / {addressOnly} address-only</dd>
              </div>
              <div>
                <dt>Last refreshed</dt>
                <dd>{formatRelative(refreshedAt, now)}</dd>
              </div>
            </dl>
          </div>

          <div className="grid">
            {CHAINS.map((c) => (
              <ChainCard key={c.id} chain={c} input={account} globalTok={globalTok} onReceive={setReceiveChain} onHistory={setHistoryChain} />
            ))}
          </div>

          <RewardBasket account={account} refreshTok={String(globalTok)} />

          <details className="advanced">
            <summary>Advanced</summary>

            <div className="adv-block">
              <h4>Host-vault proofs</h4>
              <p className="muted">
                BTC, ETH, and other host-chain vault views land here once Bridge exposes the wallet
                snapshot proof — native vault assets shown distinct from silver representations.
              </p>
              <code>native_host_vault_wallet_snapshot</code>
            </div>

            <div className="adv-block">
              <h4>Raw denoms</h4>
              <dl className="adv-rows">
                {CHAINS.map((c) => (
                  <div key={c.id}>
                    <dt>{c.displayDenom}</dt>
                    <dd className="mono">{c.denom}</dd>
                  </div>
                ))}
                {KNOWN_VOUCHERS.map((v) => (
                  <div key={v.denom}>
                    <dt>{v.ticker}</dt>
                    <dd className="mono" title={v.denom}>{v.denom}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="adv-block">
              <h4>Chain IDs</h4>
              <dl className="adv-rows">
                {CHAINS.map((c) => (
                  <div key={c.id}>
                    <dt>{c.name}</dt>
                    <dd className="mono">{c.id}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="adv-block">
              <h4>RPC / REST status</h4>
              <dl className="adv-rows">
                {CHAINS.map((c) => (
                  <div key={c.id}>
                    <dt>{c.name} · {c.statusLabel}</dt>
                    <dd className="mono" title={`${c.rpc}${c.rest ? ' · ' + c.rest : ''}`}>
                      {c.rpc}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </details>

          {receiveChain && (
            <ReceiveModal account={account} initialChain={receiveChain} onClose={() => setReceiveChain(null)} />
          )}

          {historyChain && (
            <HistoryModal account={account} initialChain={historyChain} onClose={() => setHistoryChain(null)} />
          )}
        </>
      )}

    </>
  );
}

function ReleasePage() {
  const appImageUrl = 'https://wallet.uquad.org/downloads/QUAD-Wallet-v1-linux-x86_64.AppImage';
  const debUrl = 'https://wallet.uquad.org/downloads/QUAD-Wallet-v1-linux-amd64.deb';
  const checksumUrl = 'https://wallet.uquad.org/downloads/SHA256SUMS.txt';

  return (
    <main className="release">
      <div className="release-head">
        <div>
          <h2>QUAD Wallet v0.1.0</h2>
          <p>Alpha desktop release for 64-bit Linux — universal AppImage, or a Debian/Ubuntu .deb.</p>
        </div>
        <span className="release-state">alpha</span>
      </div>

      <div className="release-actions">
        <a className="btn release-download" href={appImageUrl} download>
          Download AppImage (universal Linux)
        </a>
        <a className="btn" href={debUrl} download>
          Debian / Ubuntu (.deb)
        </a>
        <a className="btn" href={checksumUrl} target="_blank" rel="noreferrer">
          SHA256SUMS
        </a>
      </div>

      <section className="release-boundary">
        <h3>Installed wallet</h3>
        <p>
          The download is native custody software. Keys remain in the installed application and are
          never handled by this website. The web wallet remains view-only.
        </p>
      </section>

      <section className="release-notes">
        <h3>Before using this alpha</h3>
        <ul>
          <li>Verify the SHA-256 checksum shown on the GitHub release.</li>
          <li>Back up the recovery phrase offline. There is no recovery service.</li>
          <li>Start with an amount you can afford to lose while the software is in alpha.</li>
          <li>Do not enter a recovery phrase anywhere on wallet.uquad.org.</li>
        </ul>
      </section>
    </main>
  );
}

export default function App() {
  const [page, setPage] = useState<'wallet' | 'validators' | 'bridge' | 'release'>(() =>
    window.location.hash === '#release' ? 'release' : 'wallet',
  );

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>QUAD</h1>
          <nav className="nav">
            <button
              className={`nav-btn ${page === 'wallet' ? 'nav-on' : ''}`}
              onClick={() => setPage('wallet')}
            >
              Wallet
            </button>
            <button
              className={`nav-btn ${page === 'validators' ? 'nav-on' : ''}`}
              onClick={() => setPage('validators')}
            >
              Validators
            </button>
            <button
              className={`nav-btn ${page === 'bridge' ? 'nav-on' : ''}`}
              onClick={() => setPage('bridge')}
            >
              Bridge
            </button>
            <button
              className={`nav-btn ${page === 'release' ? 'nav-on' : ''}`}
              onClick={() => setPage('release')}
            >
              Linux v1
            </button>
          </nav>
        </div>
        <span className="watch-only" title="read-only — no keys, nothing to sign">
          watch-only
        </span>
      </header>

      {page === 'wallet' ? (
        <WalletPage />
      ) : page === 'validators' ? (
        <ValidatorsPage />
      ) : page === 'bridge' ? (
        <BridgeObserve />
      ) : (
        <ReleasePage />
      )}

      <footer className="foot">
        Public observer only. No signing, seed phrases, or private keys are accepted here.
      </footer>
    </div>
  );
}

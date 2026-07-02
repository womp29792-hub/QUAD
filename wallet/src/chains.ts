// The island carries its own registry.
//
// The QUAD stack is deliberately not in the Cosmos chain-registry yet, so this
// file is the wallet's local registry. Keep it boring, explicit, and easy to
// audit.
//
// Key model: every chain listed here currently uses SLIP-44 coinType 118, so a
// single secp256k1 account is the same 20 bytes on each chain. The wallet can
// re-encode one account under each bech32 prefix without deriving a new key.
// If any chain later adopts its own coinType, it must move to separate HD
// derivation and should no longer be reached by prefix re-encoding.

export type ChainStatus = 'live' | 'partial' | 'pending';
export type QueryMode = 'rest-bank' | 'address-only';

// A denom the chain accepts for fees. The first entry is the default.
//
// Core's fee rule (x/fee FeeVortex ante): a normal tx fee must be one positive
// uquad coin and must clear the gas floor, currently ceil(gas_wanted / 400).
// Core charges exactly the fee amount the tx includes, then x/fee splits it
// (validator support vs sink/burn). It is not normal gas x price. The native path
// therefore pays max(flat POLICY fee, Core floor), while the gas LIMIT comes live
// from /simulate (fallbacks in native.ts NATIVE_GAS: send/IBC 120k, delegate 250k,
// claim 120k*validators). `gasPrice` is kept for the older web/CosmJS path.
export interface FeeToken {
  denom: string;
  displayDenom: string;
  gasPrice: string; // gas x price — web/CosmJS path only; Core does not require it
  flatFee?: string; // flat POLICY fee in base units (e.g. '2000' uquad) — native default
}

export interface ChainConfig {
  id: string;
  name: string;
  economy: string;
  rpc: string;
  rest?: string;
  prefix: string;
  coinType: number;
  denom: string;
  displayDenom: string;
  decimals: number;
  accent: string;
  logo?: string;
  status: ChainStatus;
  statusLabel: string;
  queryMode: QueryMode;
  // Query-only: balances read, but no user-signable send (e.g. a read_only node).
  readOnly?: boolean;
  // No standard tx-search surface (e.g. the Bridge LCD adapter serves balances/account
  // but not /cosmos/tx/v1beta1/txs, and the account is a custom fee_balance ledger, not
  // x/bank MsgSends). The History view shows "not available" instead of erroring.
  noTxHistory?: boolean;
  // The chain credits user-swap targets (e.g. ATOM) in EndBlock with no tx events, so normal
  // tx-history can't see incoming deliveries. When set, the History view reads them from the
  // read-only settler-ledger adapter at <rest-origin>/user-swap-history/<addr> instead.
  deliveryHistory?: boolean;
  feeTokens: FeeToken[];
  // gRPC query path for a custom fee module, read live over the Tendermint RPC
  // abci_query (the REST gateway does not expose it). e.g. '/quad.fee.v1.Query/Params'.
  // When set, the native path sources the fee denom (and burn share) from the chain.
  feeParamsAbci?: string;
  notes: string;
  explorerAccount?: string; // URL template with {address}; button hidden until set
}

export const CHAINS: ChainConfig[] = [
  {
    // Confirmed from https://core.uquad.org/chain.json
    id: 'quad',
    name: 'QUAD Core',
    economy: 'sovereign economic core',
    rpc: 'https://core.uquad.org/rpc',
    rest: 'https://core.uquad.org/api',
    prefix: 'quad',
    coinType: 118,
    denom: 'uquad',
    displayDenom: 'QUAD',
    decimals: 6,
    accent: '#d4af37',
    logo: 'https://core.uquad.org/assets/Q_token.png',
    status: 'live',
    statusLabel: 'live read',
    queryMode: 'rest-bank',
    // QUAD is flat-fee (FeeVortex: a single positive uquad coin). The native path
    // reads the fee denom + burn share live from the custom x/fee module over RPC.
    feeTokens: [{ denom: 'uquad', displayDenom: 'QUAD', gasPrice: '0.025', flatFee: '2000' }],
    feeParamsAbci: '/quad.fee.v1.Query/Params',
    notes: 'Public chain metadata, REST, and RPC are reachable.',
  },
  {
    // Confirmed from https://infra.uquad.org/chain.json
    id: 'infra',
    name: 'Infra',
    economy: 'provable memory layer',
    rpc: 'https://infra.uquad.org/rpc',
    rest: 'https://infra.uquad.org/rest',
    prefix: 'infra',
    coinType: 118,
    denom: 'ubight',
    displayDenom: 'BIGHT',
    decimals: 6,
    accent: '#3aa0ff',
    logo: 'https://infra.uquad.org/assets/bight_token.png',
    status: 'live',
    statusLabel: 'live read',
    queryMode: 'rest-bank',
    // Infra is plain-SDK flat-fee (empty minimum-gas-prices); any positive ubight
    // coin clears. No custom fee-params query is exposed, so denom comes from here.
    feeTokens: [{ denom: 'ubight', displayDenom: 'BIGHT', gasPrice: '0.025', flatFee: '2000' }],
    notes: 'Public chain metadata, REST, and RPC are reachable.',
  },
  {
    // Live chain-id is bridge-1 (RPC /status network + :1317 /healthz). OBOL balance is the
    // account fee_balance, read via the Keplr-minimum LCD adapter (ops/bridge_wallet_lcd_server.py)
    // exposed at /rest. Bridge runs a read_only transport node, so this is QUERY-ONLY here — no
    // user send until SDK message execution opens (the adapter's /simulate returns 501).
    id: 'bridge-1',
    name: 'Bridge',
    economy: 'outside-asset border and routing chain',
    rpc: 'https://bridge.uquad.org/rpc',
    rest: 'https://bridge.uquad.org/rest',
    prefix: 'bridge',
    coinType: 118,
    denom: 'uobol',
    displayDenom: 'OBOL',
    decimals: 6,
    accent: '#6ee7b7',
    status: 'live',
    statusLabel: 'live read',
    queryMode: 'rest-bank',
    readOnly: true,
    noTxHistory: true,
    deliveryHistory: true, // incoming QUAD->target swap credits, via the user-swap-history adapter
    feeTokens: [{ denom: 'uobol', displayDenom: 'OBOL', gasPrice: '0.025' }],
    notes:
      'OBOL = account fee_balance via the wallet LCD adapter at https://bridge.uquad.org/rest (chain-id bridge-1). Read-only: Bridge is a read_only transport node, so no send.',
  },
  {
    // Liquid exposes a read-only wallet REST adapter at /rest so the wallet can read node,
    // balance, staking, delegation, and reward shapes without implying tx submission.
    id: 'liquid-1',
    name: 'Liquid',
    economy: 'fast liquidity and wrapper surface',
    rpc: 'https://liquid.uquad.org/rpc',
    rest: 'https://liquid.uquad.org/rest',
    prefix: 'liquid',
    coinType: 118,
    denom: 'umali',
    displayDenom: 'MALI',
    decimals: 6,
    accent: '#f472b6',
    status: 'live',
    statusLabel: 'live read',
    queryMode: 'rest-bank',
    readOnly: true,
    noTxHistory: true,
    feeTokens: [{ denom: 'umali', displayDenom: 'MALI', gasPrice: '0.025' }],
    notes:
      'Public RPC and read-only REST are reachable for wallet balance/staking reads. No send or tx history until Liquid opens a proved execution surface.',
  },
];

// Swap routes — porting value off QUAD into another chain's mint.
//
// Two passes (per the stack design): the CHEAP pass routes through Liquid's AMM,
// and the EXPENSIVE pass is a direct IBC relay where the wallet signs an ICS-20
// MsgTransfer of the source denom to the destination chain's mint intake, which
// mints the destination asset to the sender (recipient derived from the IBC
// sender — same key, coinType 118 — so no memo is needed).
//
// It's a direct BUY, not a quote: the IBC transfer itself IS the purchase. QUAD is
// an inside-stack asset, so no price is discovered (quotes/oracle pricing are only
// for OUTSIDE assets bridged in via the Bridge). Because the recipient is derived
// from the sender (coinType 118), nothing is bound ahead of time — so the wallet
// never takes the receiver from a remote response, only from the trusted
// `intakeAddress` below. This IBC path is ONE-WAY (QUAD→infra only); the reverse
// (BIGHT→QUAD) comes via Liquid pools later, never this channel.
//
// Liquid is pre-SDK, so today only the IBC pass can be live. Flip `live` true and
// fill `sourceChannel` + `intakeAddress` once the intake + quad→infra channel exist.
export interface MintRoute {
  fromChainId: string; // source chain id in CHAINS (holds the asset, signs the transfer)
  toChainId: string; // destination chain id in CHAINS (mints + receives)
  sourceDenom: string; // denom sent from the source chain (e.g. 'uquad')
  mintDisplayDenom: string; // what gets minted on the destination (e.g. 'BIGHT')
  sourceChannel: string; // IBC channel on the source chain (e.g. 'channel-0')
  intakeAddress: string; // destination buy/mint-intake receiver (TRUSTED local config)
  statusPath?: string; // optional REST path on the destination to poll the buy status
  live: boolean; // IBC pass is wired and reachable
  liquidLive: boolean; // the cheaper Liquid AMM route is live (gates the primary path)
}

export const MINT_ROUTES: MintRoute[] = [
  {
    fromChainId: 'quad',
    toChainId: 'infra',
    sourceDenom: 'uquad',
    mintDisplayDenom: 'BIGHT',
    // quad→infra transfer channel (confirmed on-chain: core channel-4 → infra channel-17, STATE_OPEN).
    sourceChannel: 'channel-4',
    // TODO: the real direct-QUAD/Core mint-lane receiver, once confirmed + tested on mainnet.
    intakeAddress: '',
    statusPath: '', // set to the buy status route to poll completion (optional)
    // ⚠️ MAINNET — DO NOT flip `live` with a plain uquad IBC transfer. Infra EXCLUDES uquad
    // from the IBC/Bridgechain mint path (tools/public_intake/main.go: "direct_core_quad_excluded",
    // returns "uquad_uses_direct_core_lane", "uquad is never Bridgechain-routed"). A plain ICS-20
    // uquad transfer would land as an ibc/<hash> voucher with NO ubight returned → stranded QUAD.
    // uquad uses a separate "direct QUAD/Core mint lane"; wire THAT (verified) before enabling.
    live: false, // HELD: uquad→ubight lane unconfirmed on mainnet — see warning above
    liquidLive: false, // Liquid is pre-SDK — the cheaper AMM route is not available
  },
];

export function mintRouteFrom(chainId: string): MintRoute | undefined {
  return MINT_ROUTES.find((r) => r.fromChainId === chainId);
}

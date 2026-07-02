// Bridge observe — READ-ONLY native-acquisition surfaces.
//
// Bridge exposes no REST; its custom ABCI query surfaces instead return base64-wrapped
// JSON over the Tendermint RPC. The wallet reads them with abci_query -> atob ->
// JSON.parse. Everything here is OBSERVATION ONLY: Bridge is service-only and never a
// custody authority — the records carry no_bridge_custody_authority / wrapper_mint=false
// / host_native_asset_stays_host_side, which we surface verbatim and never infer past.
//
// Verified vs pending: a pool's `verified_amount` is the host value the Bridge has
// FINALIZED (e.g. an Ethereum beacon-finalized snapshot). Value that has landed on the
// host chain but not yet finalized is intentionally NOT counted here, so the honest
// wallet shows "verified X + (host on-chain − verified) pending finality".

const BRIDGE_RPC = 'https://bridge.uquad.org/rpc';

interface AbciResponse {
  result?: { response?: { code?: number; value?: string | null; log?: string } };
}

/** One ABCI query → decoded JSON, or null on a non-zero code / empty value. */
export async function abciQueryJson<T = unknown>(path: string, rpc = BRIDGE_RPC): Promise<T | null> {
  // Tendermint wants the path as a quoted string param; slashes stay literal.
  const url = `${rpc}/abci_query?path=%22${path}%22`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as AbciResponse;
  const r = data.result?.response;
  if (!r || r.code !== 0 || !r.value) return null;
  try {
    return JSON.parse(atob(r.value)) as T;
  } catch {
    return null;
  }
}

// ---- owner-vault protocol pool: the acquired host-native asset, per owner chain ----

export interface OwnerVaultSlice {
  slice_id: string; // e.g. exchange_conversion:19:quad:slice:1
  module: string; // e.g. x/bridge
  available_amount: string; // base units
  locked_amount: string;
  pending_outbound_amount: string;
  encumbered_amount: string;
}

export interface OwnerVaultPool {
  pool_id: string;
  owner_chain_id: string; // e.g. quad
  cosmos_address: string; // bridge1… (the Bridge-side protocol address)
  host_id: string; // e.g. ethereum-mainnet
  host_chain_id: string; // e.g. "1"
  host_vault_address: string; // 0x… on the host chain
  native_asset: string; // e.g. erc20:ethereum-mainnet/usdc
  asset_denom: string; // e.g. uusdc
  verified_amount: string; // FINALIZED + verified host amount (base units)
  finalized_height: number; // host-chain height of the verified snapshot
  proof_root: string; // chains the host tx / payout / intake hashes
  module_slices: OwnerVaultSlice[];
  // doctrine flags — render verbatim, never infer past them
  no_bridge_custody_authority: boolean;
  host_native_asset_stays_host_side: boolean;
  bridge_service_only: boolean;
  wrapper_mint: boolean;
  local_modules_are_accounting_claims: boolean;
}

export interface OwnerVaultPoolRecord {
  pool: OwnerVaultPool;
  block_height: number;
  block_unix_time: number;
  verified_amount?: string;
}

/**
 * Owner-vault pool path. `hostVaultKey` is the full key after the owner segment, e.g.
 * for the live mainnet USDC vault:
 *   ethereum-mainnet/erc20-owner-vault/ethereum-mainnet/usdc/quad/x-bridge
 */
export function ownerVaultPath(owner: string, hostVaultKey: string): string {
  return `/bridge/native-vault/protocol-pool/${owner}/${hostVaultKey}`;
}

export function getOwnerVaultPool(
  owner: string,
  hostVaultKey: string,
  rpc = BRIDGE_RPC,
): Promise<OwnerVaultPoolRecord | null> {
  return abciQueryJson<OwnerVaultPoolRecord>(ownerVaultPath(owner, hostVaultKey), rpc);
}

// ---- source-pool inventory truth: Bridge's OWN buy inventory, not user funds ----

export interface InventoryTruth {
  host_id: string;
  host_asset: string;
  host_chain_id?: string;
  order_count?: number;
  available_inventory_wei: string;
  pending_host_fill_wei: string;
  liquidity_status: string;
  inventory_balance_proved: boolean;
  live_host_balance_proved: boolean;
}

export function getInventoryTruth(
  hostId: string,
  hostAsset: string,
  rpc = BRIDGE_RPC,
): Promise<InventoryTruth | null> {
  return abciQueryJson<InventoryTruth>(`/bridge/native-acquisition/inventory-truth/${hostId}/${hostAsset}`, rpc);
}

// ---- buyable source pools (Cosmos-side): what the Bridge can sell out of inventory ----
//
// "Pools to buy from" = the native-acquisition source/inventory pools, keyed by
// (host, asset) on the same inventory-truth surface. Cosmos pools keep a buy cheap —
// ETH/BTC host execution is expensive — so the wallet observes the Cosmos side. A pool
// with available inventory can fill a buy; otherwise it defers / refuses / quarantines.
// OBSERVE-ONLY: this reads the pool's liquidity, it does NOT place an order or price a fill.

export interface BuyablePool {
  host: string; // inventory-truth host_id, e.g. neutron
  asset: string; // inventory-truth host_asset, e.g. untrn
  display: string; // e.g. NTRN
  decimals: number;
}

// Confirmed-live Cosmos pools (inventory-truth resolves for both). Extend as more open.
export const COSMOS_POOLS: BuyablePool[] = [
  { host: 'neutron', asset: 'untrn', display: 'NTRN', decimals: 6 },
  { host: 'injective', asset: 'inj', display: 'INJ', decimals: 18 },
];

export interface PoolInventory {
  pool: BuyablePool;
  availableBaseUnits: string; // available_inventory_wei, base units
  liquidityStatus: string; // e.g. recorded_order_truth_no_live_balance
  liveBalanceProved: boolean; // false until a live host balance is proved
  orderCount: number;
}

/** Read one pool's live inventory off the inventory-truth surface. */
export async function getPoolInventory(pool: BuyablePool, rpc = BRIDGE_RPC): Promise<PoolInventory | null> {
  const inv = await getInventoryTruth(pool.host, pool.asset, rpc);
  if (!inv) return null;
  return {
    pool,
    availableBaseUnits: inv.available_inventory_wei ?? '0',
    liquidityStatus: inv.liquidity_status ?? 'unknown',
    liveBalanceProved: inv.live_host_balance_proved === true,
    orderCount: inv.order_count ?? 0,
  };
}

/** Read every Cosmos pool's live inventory (caller filters nulls). */
export function getCosmosPools(rpc = BRIDGE_RPC): Promise<(PoolInventory | null)[]> {
  return Promise.all(COSMOS_POOLS.map((p) => getPoolInventory(p, rpc)));
}

// ---- source-pool holdings (THE FILL SIDE): the pool ledger ----
//
// IMPORTANT: inventory-truth above is ORDER-RECORD truth — it flags
// `inventory_receipts_are_not_live_host_balance` and reads 0 available. The pool holdings a
// swap actually fills from are the Bridge pool ledger: BTC/ETH/USDC/PAXG host pools + the INJ
// cosmos source-holding, all on the bridge pool EOA. THIS is what a swap quotes its fill
// against; getCosmosPools above is order-record observe only.
//
// TWO sources, live-first:
//  1. LIVE — /api/bridge/intake/pool, the auto-updated pool ledger: real eth_getBalance /
//     ERC20 balanceOf for ETH/PAXG/USDC + Bridge ABCI source-aggregation buckets for INJ/ATOM,
//     cached ~20s server-side. `fresh:true`, carries observed_at.
//  2. STATIC — /data/bridge-pool-value.json, the snapshot the ledger page falls back to. Used
//     when the live endpoint is unreachable, and to fill any asset the live read doesn't cover.
// getPoolBasket merges them (live wins per-asset; static fills only the gaps), so the swap
// auto-upgrades to the live ledger when reachable and degrades to the snapshot otherwise.

const BRIDGE_HOST = 'https://bridge.uquad.org';

export interface PoolAsset {
  pool: string; // "INJ pool"
  asset: string; // "INJ" (upper-cased)
  chain: string; // bridge-source-inventory | ethereum-mainnet | bitcoin-mainnet
  displayAmount: string; // human amount, e.g. "10.901307673864232702"
  amountBaseUnits: string;
  baseUnit: string;
  status: string;
  fresh?: boolean; // true = from the live ledger; false/undefined = static snapshot
}

interface PoolValueRecord {
  updated?: string;
  pool_assets?: Array<{
    pool?: string;
    asset?: string;
    chain?: string;
    display_amount?: string;
    amount_base_units?: string;
    base_unit?: string;
    status?: string;
  }>;
}

// Shape of the live /api/bridge/intake/pool snapshot (only the fields the basket needs).
interface LivePoolRow {
  asset?: string;
  denom?: string;
  provider?: string;
  display_amount?: string;
  balance_tokens?: string;
  balance_base_units?: string;
  available_source_amount?: string;
  source?: string;
  status?: string;
  fresh?: boolean;
}
interface LivePoolSnapshot {
  status?: string; // "live" | "missing_pool_address" | "live_read_failed"
  observed_at?: string;
  assets?: LivePoolRow[]; // host-chain reads (ETH/PAXG/USDC)
  source_inventory_assets?: LivePoolRow[]; // cosmos source buckets (INJ/ATOM)
}

function liveRowToAsset(r: LivePoolRow): PoolAsset | null {
  const asset = (r.asset ?? '').toUpperCase();
  if (!asset) return null;
  // Prefer the truly-fillable available amount, then live balance, then display.
  const display = r.available_source_amount || r.balance_tokens || r.display_amount || '0';
  return {
    pool: `${asset} pool`,
    asset,
    chain: r.provider ?? r.source ?? 'live',
    displayAmount: display,
    amountBaseUnits: r.balance_base_units ?? '0',
    baseUnit: r.denom ?? '',
    status: r.status ?? r.source ?? '',
    fresh: true,
  };
}

/** The auto-updated live pool ledger, or [] if unreachable / not live. */
export async function getLivePoolBasket(host = BRIDGE_HOST): Promise<PoolAsset[]> {
  try {
    const res = await fetch(`${host}/api/bridge/intake/pool`);
    if (!res.ok) return [];
    const j = (await res.json()) as LivePoolSnapshot;
    if (j.status !== 'live') return [];
    const rows = [...(j.assets ?? []), ...(j.source_inventory_assets ?? [])];
    const out: PoolAsset[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      const a = liveRowToAsset(r);
      if (a && !seen.has(a.asset)) {
        seen.add(a.asset);
        out.push(a);
      }
    }
    return out;
  } catch {
    return [];
  }
}

/** The static pool-value snapshot the ledger page falls back to. */
export async function getStaticPoolBasket(host = BRIDGE_HOST): Promise<PoolAsset[]> {
  try {
    const res = await fetch(`${host}/data/bridge-pool-value.json`);
    if (!res.ok) return [];
    const j = (await res.json()) as PoolValueRecord;
    return (j.pool_assets ?? []).map((a) => ({
      pool: a.pool ?? '',
      asset: (a.asset ?? '').toUpperCase(),
      chain: a.chain ?? '',
      displayAmount: a.display_amount ?? '0',
      amountBaseUnits: a.amount_base_units ?? '0',
      baseUnit: a.base_unit ?? '',
      status: a.status ?? '',
      fresh: false,
    }));
  } catch {
    return [];
  }
}

/**
 * Pool holdings the Bridge can fill a swap from. Live ledger first (auto-updated), static
 * snapshot fills any asset the live read doesn't cover; if live is unreachable, returns the
 * snapshot alone (the prior behaviour).
 */
export async function getPoolBasket(host = BRIDGE_HOST): Promise<PoolAsset[]> {
  const [live, snapshot] = await Promise.all([
    getLivePoolBasket(host),
    getStaticPoolBasket(host),
  ]);
  if (!live.length) return snapshot;
  const seen = new Set(live.map((a) => a.asset));
  return [...live, ...snapshot.filter((a) => !seen.has(a.asset))];
}

/** Live available display amount of a target asset in the basket (e.g. "INJ"), or 0. */
export function poolAvailable(basket: PoolAsset[], asset: string): number {
  const p = basket.find((a) => a.asset === asset.toUpperCase());
  return p ? Number(p.displayAmount) || 0 : 0;
}

// ---- per-request lifecycle: order → payment-receipt → receiver-ack ----
// (each keyed by the acquisition request_id; readiness's request_id passing is TBD)

export type NativeAcqStage = 'order' | 'payment-receipt' | 'receiver-ack';

export function getNativeAcq<T = unknown>(
  stage: NativeAcqStage,
  requestId: string,
  rpc = BRIDGE_RPC,
): Promise<T | null> {
  return abciQueryJson<T>(`/bridge/native-acquisition/${stage}/${requestId}`, rpc);
}

// ---- proof root: the host-chain tx hashes backing the verified snapshot ----

export interface ProofRoot {
  raw: string;
  snapshotTx?: string;
  block?: string;
  payoutTx?: string;
  intakeTx?: string;
}

/**
 * Pull the host tx hashes out of a proof_root like
 *   ethereum-mainnet-usdc-owner-vault-snapshot/tx/0x…/block/N/payout/0x…/intake/0x…
 */
export function parseProofRoot(root: string): ProofRoot {
  const parts = (root ?? '').split('/');
  const after = (key: string): string | undefined => {
    const i = parts.indexOf(key);
    return i >= 0 && i + 1 < parts.length ? parts[i + 1] : undefined;
  };
  return {
    raw: root,
    snapshotTx: after('tx'),
    block: after('block'),
    payoutTx: after('payout'),
    intakeTx: after('intake'),
  };
}

// ---- summary for the observe UI ----

export interface OwnerVaultView {
  ownerChainId: string;
  hostId: string;
  hostVaultAddress: string;
  assetDenom: string; // uusdc
  verifiedBaseUnits: string; // finalized + verified
  finalizedHeight: number;
  proof: ProofRoot;
  slices: OwnerVaultSlice[];
  // honest "what this is / isn't"
  custodyByBridge: boolean; // always false when healthy
  hostSideNative: boolean;
  isWrapperMint: boolean; // always false when healthy
  serviceOnly: boolean;
}

/** Flatten a pool record into a view the UI can render without re-reading the doctrine. */
export function ownerVaultView(rec: OwnerVaultPoolRecord): OwnerVaultView {
  const p = rec.pool;
  return {
    ownerChainId: p.owner_chain_id,
    hostId: p.host_id,
    hostVaultAddress: p.host_vault_address,
    assetDenom: p.asset_denom,
    verifiedBaseUnits: p.verified_amount,
    finalizedHeight: p.finalized_height,
    proof: parseProofRoot(p.proof_root),
    slices: p.module_slices ?? [],
    custodyByBridge: p.no_bridge_custody_authority === false,
    hostSideNative: p.host_native_asset_stays_host_side === true,
    isWrapperMint: p.wrapper_mint === true,
    serviceOnly: p.bridge_service_only === true,
  };
}

// ---- bridge intake quote server: bound quotes + the live route matrix ----
//
// POST /api/bridge/intake/quote returns a BOUND quote — a quote_id, the deposit/relay address to
// pay, a required memo binding the payment to the quote, and the net output the bridge will
// deliver. This is the EXECUTABLE counterpart to pricing.ts's local USD cross-rate: pricing.ts is
// indicative; the server quote is what a real buy actually pays and receives. The server validates
// the lane and returns a typed refusal (public_status "quote_refused" + reason_code) when a route
// is not payable (e.g. an ETH->cosmos output whose bridge-side settlement isn't wired yet).

export interface BridgeQuoteRoute {
  route_id: string;
  source_asset: string;
  target_asset: string;
  source_family: string; // cosmos_ibc | ethereum_erc20
}

export interface BridgeQuotePaymentInstruction {
  status?: string;
  send_mode?: string;
  deposit_instruction_ready?: boolean;
  direct_token_transfer_allowed?: boolean;
  deposit_address?: string;
  send_to_address?: string;
  source_relay_address?: string;
  bridge_intake_address?: string;
  source_token_contract?: string;
  source_token_decimals?: number;
  amount_to_send_base_units?: string;
  memo?: string;
  memo_required?: boolean;
  memo_supported?: boolean;
  stack_receiver_address?: string;
  expected_packet_sender_address?: string;
  expected_source_eth_address?: string;
}

export interface BridgeQuote {
  public_status?: string; // "quote_ready_*" when payable; "quote_refused" otherwise
  reason_code?: string; // set on refusal (e.g. cosmos_output_settlement_not_wired)
  message?: string;
  quote_id?: string;
  route_id?: string;
  source_asset?: string;
  target_asset?: string;
  source_denom?: string;
  target_denom?: string;
  source_family?: string;
  source_channel?: string;
  source_token_decimals?: number;
  target_token_decimals?: number;
  bridge_intake_address?: string;
  send_to_address?: string;
  net_output_tokens?: string;
  net_output_base_units?: string;
  source_amount_tokens?: string;
  source_amount_base_units?: string;
  // Stack-internal swaps are charged in the source asset; the bridge takes its fee from the source
  // (reconciled with actual gas) rather than a separate OBOL gas fee.
  bridge_fee_asset?: string;
  bridge_fee_source_tokens?: string;
  bridge_fee_source_base_units?: string;
  expires_at?: string;
  receiver_ref?: string;
  quote_ref?: string;
  sender_binding?: string;
  payment_instruction?: BridgeQuotePaymentInstruction;
  supported_routes?: BridgeQuoteRoute[]; // present on an unsupported_route refusal
}

export interface BridgeQuoteRequest {
  sourceAsset: string;
  targetAsset: string;
  amount: string; // human tokens, e.g. "0.1"
  recipient: string; // bridge1... stack receiver (the caller's own address)
  sourceAddress?: string; // required for shared-pool ERC20 (the Ethereum sender)
  sourceCustody?: string; // "bridge_stack" selects the in-house bridge-held source (vs the external relay route)
}

/** True when a quote came back as a bound, payable quote (not a typed refusal). */
export function quoteIsReady(q: BridgeQuote | null): boolean {
  return Boolean(q && typeof q.public_status === 'string' && q.public_status.startsWith('quote_ready') && q.quote_id);
}

/**
 * Fetch a BOUND quote from the bridge intake quote server. Returns the server response (ready quote
 * or typed refusal) so the UI can branch on public_status/reason_code; returns null only on a
 * transport failure. The recipient is the caller's OWN address echoed for confirmation — never
 * adopt a receiver from the response.
 */
export async function fetchBridgeQuote(req: BridgeQuoteRequest, host = BRIDGE_HOST): Promise<BridgeQuote | null> {
  try {
    const body: Record<string, string> = {
      source_asset: req.sourceAsset,
      target_asset: req.targetAsset,
      amount: req.amount,
      recipient: req.recipient,
    };
    if (req.sourceAddress) body.source_address = req.sourceAddress;
    if (req.sourceCustody) body.source_custody = req.sourceCustody;
    const res = await fetch(`${host}/api/bridge/intake/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as BridgeQuote;
  } catch {
    return null;
  }
}

/** The live route matrix (every source->target lane the quote server supports); [] if unreachable. */
export async function fetchBridgeMatrix(host = BRIDGE_HOST): Promise<BridgeQuoteRoute[]> {
  try {
    const res = await fetch(`${host}/api/bridge/intake/manifest`);
    if (!res.ok) return [];
    const j = (await res.json()) as { supported_routes?: BridgeQuoteRoute[]; routes?: BridgeQuoteRoute[] };
    return (j.supported_routes ?? j.routes ?? []).filter((r) => r && r.route_id && r.source_asset && r.target_asset);
  } catch {
    return [];
  }
}

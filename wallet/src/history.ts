// Transaction history — read-only, safe for the public copy.
//
// The QUAD-stack chains run a modern SDK whose tx-search REST takes a `query`
// param (the older `events` param returns "query cannot be empty"). We ask for
// txs where the account is the sender and, separately, the recipient, then read
// the decoded messages — body.messages[] with @type + from/to/amount is stable
// across SDK versions, unlike the event-log encoding. Only bank MsgSends are
// surfaced; that's the history a wallet cares about.

import { useEffect, useState } from 'react';
import type { ChainConfig } from './chains';
import { cleanChainError } from './errors';
import { readCached } from './queryCache';

export interface TxRow {
  hash: string;
  height: number;
  timestamp?: string;
  direction: 'in' | 'out' | 'self';
  counterparty?: string;
  denom: string;
  amount: string;
  success: boolean;
  kind?: 'send' | 'swap' | 'delivery'; // 'swap' = outgoing MsgSwapToBridge (pay QUAD); 'delivery' = the incoming target credit on the bridge
  targetAsset?: string; // swaps/deliveries: the target asset (e.g. 'ATOM')
}

export interface HistoryState {
  loading: boolean;
  error?: string;
  rows: TxRow[];
  unsupported?: boolean; // chain has no tx-history surface (e.g. Bridge)
}

interface RawCoin {
  denom?: string;
  amount?: string;
}
interface RawMsg {
  '@type'?: string;
  from_address?: string;
  to_address?: string;
  amount?: RawCoin[];
  // quad.swap.v1.MsgSwapToBridge fields (the QUAD-pay swap): creator pays uquad, target delivered on the bridge.
  creator?: string;
  source_amount?: string;
  target_asset?: string;
  recipient?: string;
}
interface RawTxResponse {
  txhash?: string;
  height?: string;
  timestamp?: string;
  code?: number;
  tx?: { body?: { messages?: RawMsg[] } };
}
interface TxsResponse {
  tx_responses?: RawTxResponse[];
  message?: string;
}

const MSG_SEND = '/cosmos.bank.v1beta1.MsgSend';
const MSG_SWAP_TO_BRIDGE = '/quad.swap.v1.MsgSwapToBridge';

function joinRest(rest: string, path: string): string {
  return `${rest.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

async function fetchTxResponses(rest: string, clause: string): Promise<RawTxResponse[]> {
  const base = joinRest(rest, '/cosmos/tx/v1beta1/txs');
  const tail = 'order_by=ORDER_BY_DESC&pagination.limit=25';
  let lastErr: Error | undefined;
  // `query` is correct for these chains; keep `events` as a fallback for older ones.
  for (const param of ['query', 'events'] as const) {
    const url = `${base}?${param}=${encodeURIComponent(clause)}&${tail}`;
    try {
      const res = await fetch(url);
      const data = (await res.json().catch(() => ({}))) as TxsResponse;
      if (res.ok && Array.isArray(data.tx_responses)) return data.tx_responses;
      lastErr = new Error(data.message || `${res.status}`);
    } catch (e) {
      lastErr = e as Error;
    }
  }
  throw lastErr ?? new Error('tx query failed');
}

function toRow(r: RawTxResponse, address: string): TxRow | undefined {
  const msgs = r.tx?.body?.messages ?? [];
  const base = {
    hash: r.txhash ?? '',
    height: Number(r.height ?? '0'),
    timestamp: r.timestamp,
    success: (r.code ?? 0) === 0,
  };

  const send = msgs.find(
    (m) => m['@type'] === MSG_SEND && (m.from_address === address || m.to_address === address),
  );
  if (send) {
    const coin = send.amount?.[0];
    const from = send.from_address ?? '';
    const to = send.to_address ?? '';
    const direction: TxRow['direction'] =
      from === address && to === address ? 'self' : from === address ? 'out' : 'in';
    return {
      ...base,
      direction,
      counterparty: direction === 'out' ? to : from,
      denom: coin?.denom ?? '',
      amount: coin?.amount ?? '0',
      kind: 'send',
    };
  }

  // quad.swap.v1.MsgSwapToBridge — the user paid their OWN QUAD (creator); the target lands on the
  // bridge for `recipient`. Surfaced as an outgoing QUAD row tagged with the target asset. (The matching
  // ATOM credit on the bridge comes from the bridge delivery-history surface, not this core query.)
  const swap = msgs.find((m) => m['@type'] === MSG_SWAP_TO_BRIDGE && m.creator === address);
  if (swap) {
    return {
      ...base,
      direction: 'out',
      counterparty: swap.recipient ?? '',
      denom: 'uquad',
      amount: swap.source_amount ?? '0',
      kind: 'swap',
      targetAsset: (swap.target_asset ?? '').toUpperCase(),
    };
  }

  return undefined;
}

/** Sent + received bank transfers for `address` (already re-encoded to the chain). */
export function useTxHistory(chain: ChainConfig, address: string, refreshTok = ''): HistoryState {
  const [state, setState] = useState<HistoryState>({ loading: false, rows: [] });

  useEffect(() => {
    const addr = address.trim();
    if (chain.noTxHistory) {
      setState({ loading: false, rows: [], unsupported: true });
      return;
    }
    if (!addr || chain.queryMode !== 'rest-bank' || !chain.rest) {
      setState({ loading: false, rows: [] });
      return;
    }
    const rest = chain.rest;
    let cancelled = false;
    setState({ loading: true, rows: [] });

    (async () => {
      try {
        const [sent, recv] = await Promise.all([
          readCached<RawTxResponse[]>(
            `history-sent:${rest}:${addr}:${refreshTok}`,
            20_000,
            () => fetchTxResponses(rest, `message.sender='${addr}'`),
          ),
          readCached<RawTxResponse[]>(
            `history-recv:${rest}:${addr}:${refreshTok}`,
            20_000,
            () => fetchTxResponses(rest, `transfer.recipient='${addr}'`),
          ),
        ]);
        const byHash = new Map<string, TxRow>();
        for (const r of [...sent, ...recv]) {
          const row = toRow(r, addr);
          if (row && row.hash && !byHash.has(row.hash)) byHash.set(row.hash, row);
        }
        const rows = [...byHash.values()].sort((a, b) => b.height - a.height).slice(0, 40);
        if (!cancelled) setState({ loading: false, rows });
      } catch (e) {
        if (!cancelled) setState({ loading: false, rows: [], error: cleanChainError(e) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chain.queryMode, chain.rest, chain.noTxHistory, address, refreshTok]);

  return state;
}

// ---- bridge user-swap delivery history (incoming target, e.g. ATOM) ----
//
// The bridge credits a swap's target in EndBlock (the staging tx carries no events), so incoming
// deliveries are invisible to tx_search. They're read instead from the read-only settler-ledger
// adapter at <rest-origin>/user-swap-history/<addr> for chains flagged `deliveryHistory`.

interface DeliveryRec {
  request_id?: string;
  target_asset?: string;
  amount_base?: string;
  denom?: string;
  source_amount_uquad?: string;
  tx_hash?: string;
  delivered_at?: number;
  status?: string;
}
interface DeliveryResponse {
  recipient?: string;
  deliveries?: DeliveryRec[];
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText || ''}`.trim());
  return (await res.json()) as T;
}

function deliveryHistoryUrl(chain: ChainConfig, address: string): string | undefined {
  if (!chain.rest || !address) return undefined;
  try {
    const origin = new URL(chain.rest).origin; // adapter shares the bridge public origin
    return `${origin}/user-swap-history/${encodeURIComponent(address)}`;
  } catch {
    return undefined;
  }
}

function deliveryToRow(d: DeliveryRec): TxRow | undefined {
  const hash = d.tx_hash ?? '';
  if (!hash) return undefined;
  const at = Number(d.delivered_at ?? 0);
  return {
    hash,
    height: 0, // the adapter has no block height; rows are ordered by delivered_at
    timestamp: at > 0 ? new Date(at * 1000).toISOString() : undefined,
    direction: 'in',
    counterparty: '', // credited by the bridge swap settler, not a peer address
    denom: d.denom ?? '',
    amount: d.amount_base ?? '0',
    success: (d.status ?? 'delivered') === 'delivered',
    kind: 'delivery',
    targetAsset: (d.target_asset ?? '').toUpperCase(),
  };
}

/** Incoming user-swap target deliveries for `address` on a `deliveryHistory` chain (read-only adapter). */
export function useBridgeDeliveryHistory(chain: ChainConfig, address: string, refreshTok = ''): HistoryState {
  const [state, setState] = useState<HistoryState>({ loading: false, rows: [] });

  useEffect(() => {
    const addr = address.trim();
    const url = chain.deliveryHistory ? deliveryHistoryUrl(chain, addr) : undefined;
    if (!url) {
      setState({ loading: false, rows: [] });
      return;
    }
    let cancelled = false;
    setState({ loading: true, rows: [] });

    (async () => {
      try {
        const data = await readCached<DeliveryResponse>(
          `swap-deliv:${url}:${refreshTok}`,
          20_000,
          () => getJson<DeliveryResponse>(url),
        );
        const rows = (data.deliveries ?? [])
          .map(deliveryToRow)
          .filter((r): r is TxRow => !!r)
          .sort((a, b) => Date.parse(b.timestamp ?? '') - Date.parse(a.timestamp ?? ''))
          .slice(0, 40);
        if (!cancelled) setState({ loading: false, rows });
      } catch (e) {
        if (!cancelled) setState({ loading: false, rows: [], error: cleanChainError(e) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chain.deliveryHistory, chain.rest, address, refreshTok]);

  return state;
}

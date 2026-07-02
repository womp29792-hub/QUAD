import { useEffect, useState } from 'react';
import { fromBech32, toBech32 } from '@cosmjs/encoding';
import type { ChainConfig } from './chains';
import { cleanChainError } from './errors';
import { readCached } from './queryCache';

export interface Coin {
  denom: string;
  amount: string;
}

export interface BalanceState {
  address: string;
  loading: boolean;
  error?: string;
  unavailable?: string;
  coins: Coin[];
  height?: number;
}

interface BankResponse {
  balances?: Coin[];
}

interface RpcStatusResponse {
  result?: {
    sync_info?: {
      latest_block_height?: string;
    };
  };
}

/** Re-encode any Cosmos bech32 address into `prefix`: same account, new chain. */
export function addressForChain(input: string, prefix: string): string {
  const { data } = fromBech32(input.trim());
  return toBech32(prefix, data);
}

/**
 * True if `input` is a normal 20-byte Cosmos account address — not merely valid
 * bech32. fromBech32 only proves the encoding; account addresses are the 20-byte
 * ripemd160(sha256(pubkey)) hash, so weird/wrong-length bech32 strings are rejected.
 */
export function isValidAccountAddress(input: string): boolean {
  try {
    const { data } = fromBech32(input.trim());
    return data.length === 20;
  } catch {
    return false;
  }
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText || 'request failed'}`.trim());
  }
  return (await res.json()) as T;
}

async function fetchHeight(rpc: string, cacheBust = ''): Promise<number | undefined> {
  const status = await readCached<RpcStatusResponse>(
    `height:${rpc}:${cacheBust}`,
    10_000,
    () => fetchJson<RpcStatusResponse>(joinUrl(rpc, 'status')),
  );
  const raw = status.result?.sync_info?.latest_block_height;
  return raw ? Number(raw) : undefined;
}

export function useChainBalances(chain: ChainConfig, input: string, refreshTok = ''): BalanceState {
  const [state, setState] = useState<BalanceState>({ address: '', loading: false, coins: [] });

  useEffect(() => {
    const raw = input.trim();
    if (!raw) {
      setState({ address: '', loading: false, coins: [] });
      return;
    }

    let address: string;
    try {
      address = addressForChain(raw, chain.prefix);
    } catch {
      setState({ address: '', loading: false, coins: [], error: 'not a valid bech32 address' });
      return;
    }

    if (chain.queryMode !== 'rest-bank' || !chain.rest) {
      setState({ address, loading: false, coins: [], unavailable: chain.notes });
      return;
    }

    const rest = chain.rest;
    let cancelled = false;
    setState({ address, loading: true, coins: [] });

    (async () => {
      try {
        const bankUrl = joinUrl(rest, `/cosmos/bank/v1beta1/balances/${address}`);
        const [bank, height] = await Promise.all([
          readCached<BankResponse>(`bank:${rest}:${address}:${refreshTok}`, 12_000, () => fetchJson<BankResponse>(bankUrl)),
          fetchHeight(chain.rpc, refreshTok).catch(() => undefined),
        ]);
        if (!cancelled) {
          setState({
            address,
            loading: false,
            height,
            coins: bank.balances ?? [],
          });
        }
      } catch (e) {
        if (!cancelled) {
          setState({ address, loading: false, coins: [], error: cleanChainError(e) });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chain.prefix, chain.queryMode, chain.rest, chain.rpc, chain.notes, input, refreshTok]);

  return state;
}

/** Format a base-unit integer string into a grouped decimal string. */
export function formatAmount(amount: string, decimals: number): string {
  const neg = amount.startsWith('-');
  const digits = (neg ? amount.slice(1) : amount).padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals) || '0';
  const frac = decimals > 0 ? digits.slice(digits.length - decimals).replace(/0+$/, '') : '';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + grouped + (frac ? '.' + frac : '');
}

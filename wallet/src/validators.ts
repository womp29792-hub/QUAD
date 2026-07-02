import { useEffect, useState } from 'react';
import { fromBech32 } from '@cosmjs/encoding';
import type { ChainConfig } from './chains';
import { readCached } from './queryCache';

// A well-formed validator operator address for THIS chain: the chain's valoper HRP
// (e.g. 'quadvaloper') over a 20-byte payload. A malicious/MitM staking REST could
// otherwise return an attacker operator behind a spoofed moniker; reject malformed
// or wrong-chain operators so the delegate intent can never target one.
function isValoper(addr: string, chainPrefix: string): boolean {
  try {
    const { prefix, data } = fromBech32(addr);
    return prefix === `${chainPrefix}valoper` && data.length === 20;
  } catch {
    return false;
  }
}

export interface Validator {
  operator: string;
  moniker: string;
  tokens: string; // base units (bonded stake)
  commission: number; // 0..1
  jailed: boolean;
  bonded: boolean;
}

export interface ValidatorState {
  loading: boolean;
  error?: string;
  unavailable?: string;
  validators: Validator[];
  totalBonded: number; // sum of bonded tokens, for voting-power %
}

interface RawValidator {
  operator_address?: string;
  jailed?: boolean;
  status?: string;
  tokens?: string;
  description?: { moniker?: string };
  commission?: { commission_rates?: { rate?: string } };
}

interface ValidatorsResponse {
  validators?: RawValidator[];
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function useValidators(chain: ChainConfig, refreshTok = ''): ValidatorState {
  const [state, setState] = useState<ValidatorState>({ loading: false, validators: [], totalBonded: 0 });

  useEffect(() => {
    // Only the live REST chains can answer; others mirror the wallet's "not available".
    if (chain.queryMode !== 'rest-bank' || !chain.rest) {
      setState({ loading: false, validators: [], totalBonded: 0, unavailable: chain.notes });
      return;
    }

    const rest = chain.rest;
    let cancelled = false;
    setState({ loading: true, validators: [], totalBonded: 0 });

    (async () => {
      try {
        const url = joinUrl(rest, '/cosmos/staking/v1beta1/validators?pagination.limit=300');
        const data = await readCached<ValidatorsResponse>(`validators:${rest}:${refreshTok}`, 45_000, async () => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${res.status} ${res.statusText || 'request failed'}`.trim());
          return (await res.json()) as ValidatorsResponse;
        });

        const validators: Validator[] = (data.validators ?? [])
          .filter((v) => isValoper(v.operator_address ?? '', chain.prefix))
          .map((v) => ({
            operator: v.operator_address as string,
            moniker: v.description?.moniker?.trim() || (v.operator_address as string),
            tokens: v.tokens ?? '0',
            commission: Number(v.commission?.commission_rates?.rate ?? '0'),
            jailed: Boolean(v.jailed),
            bonded: v.status === 'BOND_STATUS_BONDED',
          }));

        // sort by stake, descending (BigInt-safe — token amounts can be huge)
        validators.sort((a, b) => {
          const ta = BigInt(a.tokens || '0');
          const tb = BigInt(b.tokens || '0');
          return ta < tb ? 1 : ta > tb ? -1 : 0;
        });

        const totalBonded = validators
          .filter((v) => v.bonded)
          .reduce((sum, v) => sum + Number(v.tokens || '0'), 0);

        if (!cancelled) setState({ loading: false, validators, totalBonded });
      } catch (e) {
        if (!cancelled) setState({ loading: false, validators: [], totalBonded: 0, error: (e as Error).message });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chain.queryMode, chain.rest, chain.notes, refreshTok]);

  return state;
}

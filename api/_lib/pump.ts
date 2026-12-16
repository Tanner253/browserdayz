// Creator rewards on pump.fun: where a coin's creator fees pile up, and the transactions that
// bring them home to the creator's wallet.
//
// Written from pump.fun's own published interface (github.com/pump-fun/pump-public-docs:
// idl/pump.json, idl/pump_amm.json, docs/instructions/COLLECT_CREATOR_FEE.md and
// SWEEP_FEES.md, as they stood on 8 October 2026). Two places hold a creator's fees:
//
//   on the bonding curve   fees from trades wait on the curve itself until they are swept
//                          into the creator's vault (sweep_creator_fee), from which
//                          collect_creator_fee_v2 pays the creator in plain SOL
//   on PumpSwap            once the coin has graduated: the same, pool -> vault
//                          (sweep_creator_fee), then collect_coin_creator_fee pays wrapped
//                          SOL into the creator's token account, which is then closed to
//                          turn it into plain SOL
//
// Anybody may send these: the money can only go to the creator. They apply to a coin with
// one creator, paired with SOL, which is what a coin made in the ordinary way is. A coin
// whose fees are shared out (a "sharing config") or go to holders is paid by pump.fun's own
// machinery and there is nothing here to collect: `state()` says so.
//
// Both vaults are the creator's, not the coin's: one collect brings in what every coin the
// wallet made has had swept so far. What still waits on another coin's curve or pool needs
// its own sweep first, so `madeBy()` finds every coin the wallet made (the owner, 2026-12-15:
// "does the autoclaim work for all tokens deployed onthis dev wallet?" ... "Yes, all coins").
//
// pump.fun changes its programs often. Nothing below is sent without being tried first
// (see claim() in payouts.ts): if an account list here has gone stale the try fails, no
// fee is paid, the page says the claim failed, and payouts carry on from what the treasury
// already holds.

import { ASSOCIATED_TOKEN_PROGRAM, SYSTEM_PROGRAM, b58, TOKEN_PROGRAM, WRAPPED_SOL, address, openTokenAccount, programAddress, readU64, same, tokenAccount, EMPTY_ACCOUNT_RENT, type Bytes, type Instruction, type Rpc } from './solana.js';

/** the two questions asked of the chain here */
export type Reader = Pick<Rpc, 'account' | 'tokenBalance'>;
/** and the two more asked to find every coin a wallet made */
export type Finder = Pick<Rpc, 'programAccounts' | 'mintsHeldBy'>;

export const PUMP = address('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P');
export const PUMP_AMM = address('pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA');

// the first eight bytes of an account or an instruction say which kind it is
const CURVE_KIND = [23, 183, 248, 55, 96, 216, 172, 96];
const POOL_KIND = [241, 154, 109, 4, 17, 177, 109, 188];
const SWEEP_CREATOR_FEE = Uint8Array.of(32, 246, 191, 52, 8, 201, 73, 186);
const COLLECT_CREATOR_FEE_V2 = Uint8Array.of(207, 17, 138, 242, 4, 34, 19, 56);
const COLLECT_COIN_CREATOR_FEE = Uint8Array.of(160, 57, 89, 42, 181, 139, 43, 66);


const isKind = (data: Bytes, kind: number[]) => data.length >= 8 && kind.every((v, i) => data[i] === v);
const u16le = (n: number) => Uint8Array.of(n & 255, n >> 8);

export interface CoinState {
  /** why there is nothing here to collect, when there is not */
  unsupported: string | null;
  creator: Bytes | null;
  /** the coin has left its bonding curve for PumpSwap */
  graduated: boolean;
  /** lamports that a claim would bring in now: from the curve side, and from the pool side */
  curve: bigint;
  pool: bigint;
  /** the PumpSwap pool and where it keeps its SOL, if there is one */
  poolAccount: Bytes | null;
  poolQuote: Bytes | null;
}

/** Reads where a coin's creator fees stand. */
export async function state(rpc: Reader, mint: Bytes): Promise<CoinState> {
  const none: CoinState = { unsupported: null, creator: null, graduated: false, curve: 0n, pool: 0n, poolAccount: null, poolQuote: null };
  const curveAt = programAddress(['bonding-curve', mint], PUMP);
  const curve = await rpc.account(curveAt);
  if (!curve || !same(curve.owner, PUMP) || !isKind(curve.data, CURVE_KIND) || curve.data.length < 81) return { ...none, unsupported: 'not a pump.fun coin' };
  const d = curve.data;
  const creator = d.subarray(49, 81);
  const graduated = d[48] === 1;
  // (an account written before a field existed is shorter: what is missing reads as nothing)
  const quote = d.length >= 115 ? d.subarray(83, 115) : new Uint8Array(32);
  if (!same(quote, WRAPPED_SOL) && !same(quote, new Uint8Array(32))) return { ...none, creator, graduated, unsupported: 'the coin is not paired with SOL' };
  if (d.length >= 125 && d[124] === 1) return { ...none, creator, graduated, unsupported: 'the coin pays its creator fees to holders' };
  // a creator that is itself a program's account is a sharing config: pump.fun pays those out
  const who = await rpc.account(creator);
  if (who && !same(who.owner, SYSTEM_PROGRAM)) return { ...none, creator, graduated, unsupported: 'the coin shares its creator fees between several wallets' };

  const waiting = d.length >= 133 ? readU64(d, 125) : 0n;
  const vault = await rpc.account(programAddress(['creator-vault', creator], PUMP));
  const inVault = vault && vault.lamports > EMPTY_ACCOUNT_RENT ? vault.lamports - EMPTY_ACCOUNT_RENT : 0n;
  const out: CoinState = { ...none, creator, graduated, curve: waiting + inVault };

  const poolAt = programAddress(['pool', u16le(0), programAddress(['pool-authority', mint], PUMP), mint, WRAPPED_SOL], PUMP_AMM);
  const pool = await rpc.account(poolAt);
  if (pool && same(pool.owner, PUMP_AMM) && isKind(pool.data, POOL_KIND) && pool.data.length >= 243) {
    const p = pool.data;
    const coinCreator = p.subarray(211, 243);
    // (the pool pays whoever it has down as the coin's creator: only collected when that is the same wallet)
    if (same(coinCreator, creator)) {
      const waitingInPool = p.length >= 287 ? readU64(p, 279) : 0n;
      const held = await rpc.tokenBalance(tokenAccount(programAddress(['creator_vault', creator], PUMP_AMM), WRAPPED_SOL));
      out.pool = waitingInPool + held;
      out.poolAccount = poolAt;
      out.poolQuote = p.subarray(171, 203);
    }
  }
  return out;
}

/** Curve side: sweep what is waiting into the vault, then the vault to the creator, as SOL. */
export const claimCurve = (payer: Bytes, mint: Bytes, creator: Bytes): Instruction[] => [sweepCurve(payer, mint, creator), collectCurve(creator)];

/** what waits on one coin's curve, into its creator's vault */
export function sweepCurve(payer: Bytes, mint: Bytes, creator: Bytes): Instruction {
  const curve = programAddress(['bonding-curve', mint], PUMP);
  const vault = programAddress(['creator-vault', creator], PUMP);
  const events = programAddress(['__event_authority'], PUMP);
  return {
    program: PUMP,
    data: SWEEP_CREATOR_FEE,
    keys: [
      { pubkey: payer, signer: true, writable: true },
      { pubkey: programAddress(['global'], PUMP) },
      { pubkey: mint },
      { pubkey: WRAPPED_SOL },
      { pubkey: TOKEN_PROGRAM },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM },
      { pubkey: SYSTEM_PROGRAM },
      { pubkey: curve, writable: true },
      { pubkey: tokenAccount(curve, WRAPPED_SOL), writable: true },
      { pubkey: vault, writable: true },
      { pubkey: tokenAccount(vault, WRAPPED_SOL), writable: true },
      { pubkey: events },
      { pubkey: PUMP },
    ],
  };
}

/** the creator's whole curve-side vault, every coin's sweeps in it, to the creator as SOL */
export function collectCurve(creator: Bytes): Instruction {
  const vault = programAddress(['creator-vault', creator], PUMP);
  const events = programAddress(['__event_authority'], PUMP);
  return {
    program: PUMP,
    data: COLLECT_CREATOR_FEE_V2,
    keys: [
      { pubkey: creator, writable: true },
      { pubkey: tokenAccount(creator, WRAPPED_SOL), writable: true },
      { pubkey: vault, writable: true },
      { pubkey: tokenAccount(vault, WRAPPED_SOL), writable: true },
      { pubkey: WRAPPED_SOL },
      { pubkey: TOKEN_PROGRAM },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM },
      { pubkey: SYSTEM_PROGRAM },
      { pubkey: events },
      { pubkey: PUMP },
    ],
  };
}

/**
 * Pool side: sweep what is waiting into the vault, and the vault to the creator's wrapped-SOL
 * account (opened first if there is none). Whoever pays signs; the creator need not. What
 * arrives is wrapped SOL: closing that account, which only its owner can do, hands it over
 * as plain SOL (closeTokenAccount in solana.ts).
 */
export const claimPool = (payer: Bytes, creator: Bytes, pool: Bytes, poolQuote: Bytes): Instruction[] => [sweepPool(payer, creator, pool, poolQuote), ...collectPool(payer, creator)];

/** what waits in one coin's pool, into its creator's vault */
export function sweepPool(payer: Bytes, creator: Bytes, pool: Bytes, poolQuote: Bytes): Instruction {
  const authority = programAddress(['creator_vault', creator], PUMP_AMM);
  const events = programAddress(['__event_authority'], PUMP_AMM);
  return {
    program: PUMP_AMM,
    data: SWEEP_CREATOR_FEE,
    keys: [
      { pubkey: payer, signer: true, writable: true },
      { pubkey: programAddress(['global_config'], PUMP_AMM) },
      { pubkey: pool, writable: true },
      { pubkey: WRAPPED_SOL },
      { pubkey: TOKEN_PROGRAM },
      { pubkey: poolQuote, writable: true },
      { pubkey: authority },
      { pubkey: tokenAccount(authority, WRAPPED_SOL), writable: true },
      { pubkey: SYSTEM_PROGRAM },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM },
      { pubkey: events },
      { pubkey: PUMP_AMM },
    ],
  };
}

/** the creator's whole pool-side vault to its wrapped-SOL account (opened first if there is none) */
export function collectPool(payer: Bytes, creator: Bytes): Instruction[] {
  const authority = programAddress(['creator_vault', creator], PUMP_AMM);
  const events = programAddress(['__event_authority'], PUMP_AMM);
  const mine = tokenAccount(creator, WRAPPED_SOL);
  return [
    openTokenAccount(payer, creator, WRAPPED_SOL),
    {
      program: PUMP_AMM,
      data: COLLECT_COIN_CREATOR_FEE,
      keys: [
        { pubkey: WRAPPED_SOL },
        { pubkey: TOKEN_PROGRAM },
        { pubkey: creator },
        { pubkey: authority },
        { pubkey: tokenAccount(authority, WRAPPED_SOL), writable: true },
        { pubkey: mine, writable: true },
        { pubkey: events },
        { pubkey: PUMP_AMM },
      ],
    },
  ];
}

export interface Coin {
  mint: Bytes;
  /** lamports waiting on its curve and in its pool, not yet swept into the creator's vaults (which `state()` reads) */
  curve: bigint;
  pool: bigint;
  poolAccount: Bytes | null;
  poolQuote: Bytes | null;
}

/** a curve's coin never changes: asked once a process */
const mintOf = new Map<string, Bytes>();

/**
 * Every coin a wallet made on pump.fun, with what waits on each: two questions of the chain
 * however many coins, and two more, once, for a curve whose coin is not known yet. Only coins
 * paired with SOL whose fees are the wallet's own, as `state()` asks of one coin.
 */
export async function madeBy(rpc: Finder, creator: Bytes): Promise<Coin[]> {
  const [curves, pools] = await Promise.all([
    rpc.programAccounts(PUMP, [[0, Uint8Array.from(CURVE_KIND)], [49, creator]]),
    rpc.programAccounts(PUMP_AMM, [[0, Uint8Array.from(POOL_KIND)], [211, creator]]),
  ]);
  const coins = new Map<string, Coin>();
  const coin = (mint: Bytes) => {
    let c = coins.get(b58(mint));
    if (!c) coins.set(b58(mint), (c = { mint, curve: 0n, pool: 0n, poolAccount: null, poolQuote: null }));
    return c;
  };
  for (const { pubkey, data: p } of pools) {
    if (p.length < 243) continue;
    const mint = p.subarray(43, 75);
    // (only the pool the coin graduated into, at the address pump.fun gives it)
    if (!same(pubkey, programAddress(['pool', u16le(0), programAddress(['pool-authority', mint], PUMP), mint, WRAPPED_SOL], PUMP_AMM))) continue;
    mintOf.set(b58(programAddress(['bonding-curve', mint], PUMP)), mint);
    Object.assign(coin(mint), { pool: p.length >= 287 ? readU64(p, 279) : 0n, poolAccount: pubkey, poolQuote: p.subarray(171, 203) });
  }
  const zero = new Uint8Array(32);
  for (const { pubkey, data: d } of curves) {
    // (an account older than the fees it keeps has none waiting on it)
    if (d.length < 133 || d[124] === 1) continue;
    if (!same(d.subarray(83, 115), WRAPPED_SOL) && !same(d.subarray(83, 115), zero)) continue;
    const waiting = readU64(d, 125);
    if (!waiting) continue;
    let mint = mintOf.get(b58(pubkey));
    // (a curve holds its own coin: of what it holds, the one whose curve it is)
    if (!mint) mint = (await rpc.mintsHeldBy(pubkey)).find((m) => same(programAddress(['bonding-curve', m], PUMP), pubkey));
    if (!mint) continue;
    mintOf.set(b58(pubkey), mint);
    coin(mint).curve = waiting;
  }
  return [...coins.values()];
}

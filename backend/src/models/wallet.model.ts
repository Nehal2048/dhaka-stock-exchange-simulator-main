import { Injectable } from '@nestjs/common';
import { supabase } from '../config';
import { DomainError } from '../domain-error';

// Verified against the live schema. Cast in PostgreSQL BEFORE JSON serialization.
export interface Wallet {
  userId: string;
  ledgerBalance: string;
  availableBalance: string;
  reservedBalance: string;
  updatedAt: string;
}
export interface WalletTransaction {
  id: string;
  referenceId: string;
  idempotencyKey: string | null;
  type: string;
  amount: string;
  balanceAfter: string;
  note: string | null;
  createdAt: string;
}

export class WalletDataError extends DomainError {}

export function decimal(value: unknown): string {
  if (typeof value !== 'string' || !/^-?\d+(\.\d+)?$/.test(value))
    throw new WalletDataError(
      'unavailable',
      'Exact decimal wallet value unavailable',
    );
  return value;
}
function reference(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new DomainError('unavailable', 'Transaction reference unavailable');
  return value;
}
export function walletAmount(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,12}(\.\d{1,2})?$/.test(value))
    throw new DomainError('invalidInput',
      'Use a positive BDT amount with at most two decimal places',
    );
  const [whole, fraction = ''] = value.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n || cents > 99999999999999n)
    throw new DomainError('invalidInput',
      'Amount must be between BDT 0.01 and 999,999,999,999.99',
    );
  return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
}
export interface WalletMutationResult extends WalletTransaction {
  userId: string;
}
@Injectable()
export class WalletModel {
  async getWallet(userId: string): Promise<Wallet> {
    const { data, error } = await supabase()
      .from('wallets')
      .select(
        'ledger_balance::text,available_balance::text,reserved_balance::text,updated_at',
      )
      .eq('user_id', userId)
      .maybeSingle();
    if (error)
      throw new WalletDataError(
        'unavailable',
        'Wallet is temporarily unavailable',
      );
    if (!data)
      throw new WalletDataError(
        'notFound',
        'Wallet not provisioned. Contact the simulator owner.',
      );
    return {
      userId,
      ledgerBalance: decimal(data.ledger_balance),
      availableBalance: decimal(data.available_balance),
      reservedBalance: decimal(data.reserved_balance),
      updatedAt: data.updated_at,
    };
  }
  async getCashHistory(userId: string): Promise<WalletTransaction[]> {
    const { data, error } = await supabase()
      .from('wallet_transactions')
      .select(
        'id::text,reference_id,idempotency_key,type,amount::text,balance_after::text,note,created_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(500);
    if (error || !data)
      throw new DomainError('unavailable',
        'Cash history is temporarily unavailable',
      );
    return data.map((row) => {
      if (typeof row.id !== 'string' || !/^\d+$/.test(row.id))
        throw new DomainError('unavailable',
          'Exact transaction ID unavailable',
        );
      return {
        id: row.id,
        referenceId: reference(row.reference_id),
        idempotencyKey: row.idempotency_key,
        type: row.type,
        amount: decimal(row.amount),
        balanceAfter: decimal(row.balance_after),
        note: row.note,
        createdAt: row.created_at,
      };
    });
  }
  // Keep the teammate interface; independent float-based trade settlement is unsafe.
  async getAvailableBalance(userId: string): Promise<number> {
    throw new DomainError(
      'unavailable',
      'Trading integration requires decimal amounts and atomic trade-plus-ledger settlement',
    );
  }
  async deposit(
    userId: string,
    amount: string | number,
    idempotencyKey?: string,
  ): Promise<WalletMutationResult> {
    return this.applyCash(userId, amount, 'deposit', idempotencyKey);
  }
  async withdraw(
    userId: string,
    amount: string | number,
    idempotencyKey?: string,
  ): Promise<WalletMutationResult> {
    return this.applyCash(userId, amount, 'withdrawal', idempotencyKey);
  }
  private async applyCash(
    userId: string,
    value: unknown,
    type: 'deposit' | 'withdrawal',
    key: unknown,
  ): Promise<WalletMutationResult> {
    const amount = walletAmount(value);
    if (
      typeof key !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(key)
    )
      throw new DomainError('invalidInput', 'A valid idempotency key is required');
    let result;
    try {
      result = await supabase()
        .rpc('wallet_apply', {
          p_user_id: userId,
          p_amount: amount,
          p_type: type,
          p_note: null,
          p_idempotency_key: key,
        })
        .abortSignal(AbortSignal.timeout(15000));
    } catch {
      throw new DomainError('unavailable',
        'Transaction outcome is unconfirmed. Retry the same request with the same key.',
      );
    }
    const { data, error } = result;
    if (error) {
      if (error.code === '22023')
        throw new DomainError('conflict',
          'Request parameters were rejected or this key was already used differently.',
        );
      if (
        error.code === '23514' &&
        error.message === 'Insufficient available funds'
      )
        throw new DomainError('invalidInput', 'Insufficient available funds');
      if (error.code === 'P0002')
        throw new DomainError('notFound', 'Wallet not found');
      throw new DomainError('unavailable',
        'Transaction outcome is unconfirmed. Retry the same request with the same key.',
      );
    }
    // Reject a malformed/incorrect result without inventing success. The client
    // retains its key so even an unknown committed outcome can safely be retried.
    const expected = type === 'withdrawal' ? `-${amount}` : amount;
    if (
      !data ||
      data.userId !== userId ||
      data.idempotencyKey !== key ||
      data.type !== type ||
      data.amount !== expected ||
      typeof data.id !== 'string' ||
      !/^\d+$/.test(data.id) ||
      typeof data.createdAt !== 'string'
    ) {
      throw new DomainError('unavailable',
        'Transaction outcome is unconfirmed. Retry the same request with the same key.',
      );
    }
    return {
      id: data.id,
      userId,
      referenceId: reference(data.referenceId),
      idempotencyKey: key,
      type,
      amount: decimal(data.amount),
      balanceAfter: decimal(data.balanceAfter),
      note: null,
      createdAt: data.createdAt,
    };
  }
  async debit(userId: string, amount: number, note: string): Promise<void> {
    this.mutationsDisabled();
  }
  async credit(userId: string, amount: number, note: string): Promise<void> {
    this.mutationsDisabled();
  }
  private mutationsDisabled(): never {
    throw new DomainError(
      'unavailable',
      'Simulated wallet changes await owner-approved atomic SQL, idempotency and trading integration',
    );
  }
}

import { Injectable, NotImplementedException } from '@nestjs/common';

// Feature 2: Virtual Wallet and Account Management
// Owner: Toha · Sprint 1 · Tables: database/05_wallet.sql
//
// Nehal's TradeModel (Feature 6) calls getAvailableBalance, debit and credit.
// Keep those method names and parameters as they are, so both features fit together.

export interface Wallet {
  userId: string;
  ledgerBalance: number;
  availableBalance: number;
}

@Injectable()
export class WalletModel {
  async getWallet(userId: string): Promise<Wallet> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  async getAvailableBalance(userId: string): Promise<number> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  async deposit(userId: string, amount: number): Promise<Wallet> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  async withdraw(userId: string, amount: number): Promise<Wallet> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  // Takes money out for a trade (used by Feature 6). `note` is shown in the cash history.
  async debit(userId: string, amount: number, note: string): Promise<void> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  // Adds money from a trade (used by Feature 6).
  async credit(userId: string, amount: number, note: string): Promise<void> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }

  async getCashHistory(userId: string): Promise<unknown[]> {
    throw new NotImplementedException('Wallet is not built yet (Feature 2)');
  }
}

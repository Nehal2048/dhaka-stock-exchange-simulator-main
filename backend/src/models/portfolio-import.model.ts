// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
// UML: PortfolioImport *-- ImportedHolding · Tables: portfolio_imports, imported_holdings
// Flow: upload a broker statement (PDF) -> extract() the holdings and cash -> the user
// reviews and corrects them -> confirm() creates the holdings and sets the wallet balance.
// The PDF itself is never stored, only the extracted figures.
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One company read from the statement (UML ImportedHolding).
export interface ImportedHolding {
  id: number;
  symbol: string;
  name: string | null; // company name, when the symbol is a listed company
  quantity: number;
  averageCost: number; // per share, as on the statement
  totalCost: number; // quantity × averageCost
  known: boolean; // false when the symbol isn't in the companies table
}

// One upload (UML PortfolioImport).
export interface PortfolioImport {
  id: number;
  fileName: string;
  status: string; // 'review', 'confirmed' or 'cancelled'
  cashBalance: number | null; // cash shown on the statement
  uploadedAt: string;
  confirmedAt: string | null;
  holdings: ImportedHolding[];
}

@Injectable()
export class PortfolioImportModel {
  // UML extract(): read the PDF, save what was found for review. Only for accounts that
  // haven't traded yet (an import initializes a new account).
  async upload(
    userId: string,
    fileName: string,
    pdf: Buffer,
  ): Promise<PortfolioImport> {
    throw new NotImplementedException(
      'Portfolio import is not built yet (Feature 15)',
    );
  }

  async findOne(userId: string, id: number): Promise<PortfolioImport> {
    throw new NotImplementedException(
      'Portfolio import is not built yet (Feature 15)',
    );
  }

  // The user's corrections during review (holdings and cash).
  async update(
    userId: string,
    id: number,
    changes: {
      cashBalance: number | null;
      holdings: { symbol: string; quantity: number; averageCost: number }[];
    },
  ): Promise<PortfolioImport> {
    throw new NotImplementedException(
      'Portfolio import is not built yet (Feature 15)',
    );
  }

  // UML confirm(): create the holdings and set the wallet balance.
  async confirm(userId: string, id: number): Promise<PortfolioImport> {
    throw new NotImplementedException(
      'Portfolio import is not built yet (Feature 15)',
    );
  }

  async cancel(userId: string, id: number): Promise<void> {
    throw new NotImplementedException(
      'Portfolio import is not built yet (Feature 15)',
    );
  }
}

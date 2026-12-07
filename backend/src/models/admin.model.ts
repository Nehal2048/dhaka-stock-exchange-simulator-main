// Feature 17: Admin Dashboard and User Management · Owner: Toha · Sprint 4
// UML: User (role, suspended) and SimulatorSettings · Tables: profiles, simulator_settings
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// Numbers for the top of the admin dashboard.
export interface AdminOverview {
  users: number;
  admins: number;
  suspended: number;
  newThisWeek: number;
  tradesToday: number;
  totalCash: number; // sum of all wallets' ledger balances
  lastSync: string | null; // last successful market sync (Feature 7, market_syncs)
}

// One account in the user list.
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string; // 'user' or 'admin'
  suspended: boolean; // UML User.suspended
  createdAt: string;
  lastSignInAt: string | null;
  cashBalance: number | null;
}

// UML SimulatorSettings
export interface SimulatorSettings {
  startingCapital: number; // virtual cash every new account starts with (BDT)
}

@Injectable()
export class AdminModel {
  async getOverview(): Promise<AdminOverview> {
    throw new NotImplementedException(
      'Admin dashboard is not built yet (Feature 17)',
    );
  }

  // TODO: accounts, newest first, optionally searched by name or email.
  async findUsers(search?: string): Promise<AdminUser[]> {
    throw new NotImplementedException(
      'Admin dashboard is not built yet (Feature 17)',
    );
  }

  // TODO: change a user's role and/or suspend them. An admin can't change themselves,
  // so there is always at least one admin.
  async updateUser(
    adminId: string,
    userId: string,
    changes: { role?: string; suspended?: boolean },
  ): Promise<AdminUser> {
    throw new NotImplementedException(
      'Admin dashboard is not built yet (Feature 17)',
    );
  }

  async getSettings(): Promise<SimulatorSettings> {
    throw new NotImplementedException(
      'Admin dashboard is not built yet (Feature 17)',
    );
  }

  // UML SimulatorSettings.update(startingCapital): applies to accounts created afterwards.
  async updateSettings(
    adminId: string,
    settings: SimulatorSettings,
  ): Promise<SimulatorSettings> {
    throw new NotImplementedException(
      'Admin dashboard is not built yet (Feature 17)',
    );
  }
}

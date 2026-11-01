import {
  Body,
  Controller,
  NotImplementedException,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { UserModel } from '../models/user.model';

// Feature 1: User Authentication and Profile Management (profile + roles part)
// Owner: Toha · Sprint 1 · Tables: database/04_profile_roles.sql
//
// Login, signup and password reset already work (auth.controller.ts, user.model.ts).
// Still to do: update profile (here) and user roles. For roles, add a `role` column
// in 04_profile_roles.sql, return it from UserModel.findByToken, and create
// src/roles.guard.ts to protect admin-only routes.

@Controller('profile')
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly userModel: UserModel) {}

  // TODO: add a body class with validation and an updateProfile method in UserModel.
  @Patch()
  updateProfile(
    @Req() request: any,
    @Body() body: { name?: string; phone?: string },
  ) {
    throw new NotImplementedException(
      'Profile update is not built yet (Feature 1)',
    );
  }
}

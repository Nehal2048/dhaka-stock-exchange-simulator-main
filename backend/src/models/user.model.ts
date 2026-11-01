// Feature 1: User Authentication and Profile Management · Owner: Toha
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { FRONTEND_URL, supabase } from '../config';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
}

// Emails and passwords are stored by Supabase Auth.
// Name and phone are stored in the `profiles` table (filled in by a database trigger on signup).
@Injectable()
export class UserModel {
  // Returns null instead of a token if the user must confirm their email first.
  async signUp(name: string, email: string, phone: string, password: string) {
    const { data, error } = await supabase().auth.signUp({
      email,
      password,
      options: {
        data: { name, phone },
        emailRedirectTo: `${FRONTEND_URL}/login`,
      },
    });
    if (error) throw new BadRequestException(error.message);
    if (data.user?.identities?.length === 0) {
      throw new BadRequestException(
        'An account with this email already exists',
      );
    }
    return { accessToken: data.session?.access_token ?? null };
  }

  async logIn(email: string, password: string) {
    const { data, error } = await supabase().auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw new UnauthorizedException(error.message);
    return { accessToken: data.session.access_token };
  }

  // Supabase emails a link to /reset-password with a one-time access token.
  async sendPasswordReset(email: string) {
    const { error } = await supabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${FRONTEND_URL}/reset-password`,
    });
    if (error) throw new BadRequestException(error.message);
  }

  async resetPassword(accessToken: string, newPassword: string) {
    const user = await this.findByToken(accessToken);
    if (!user) {
      throw new UnauthorizedException(
        'This reset link is invalid or has expired',
      );
    }
    const { error } = await supabase().auth.admin.updateUserById(user.id, {
      password: newPassword,
    });
    if (error) throw new BadRequestException(error.message);
  }

  // Checks the token with Supabase and returns the logged-in user, or null.
  async findByToken(accessToken: string): Promise<User | null> {
    const { data } = await supabase().auth.getUser(accessToken);
    if (!data.user) return null;

    const { data: profile } = await supabase()
      .from('profiles')
      .select('name, phone')
      .eq('id', data.user.id)
      .maybeSingle();

    return {
      id: data.user.id,
      email: data.user.email ?? '',
      name: profile?.name ?? '',
      phone: profile?.phone ?? null,
    };
  }
}

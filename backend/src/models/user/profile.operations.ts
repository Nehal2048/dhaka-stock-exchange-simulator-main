import type { User } from './account.types';
import type { AvatarOperations } from './avatar.operations';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { supabase } from '../../config';
import {
  profileFields,
  combineProfileNames,
  type ProfileChanges,
} from './profile-validation';

// Composed by UserModel; no new NestJS provider registration is required.
export class ProfileOperations {
  async readProfile(
    accessToken: string,
    avatar: Pick<AvatarOperations, 'validAvatarPath' | 'avatarBucketIsPrivate'>,
  ): Promise<User | null> {
    const client = supabase();
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) return null;
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();
    if (profileError)
      throw new ServiceUnavailableException('Profile unavailable');
    const { data: claims, error: claimsError } =
      await client.auth.getClaims(accessToken);
    if (claimsError || !claims) return null;
    let avatarUrl: string | null = null;
    if (
      profile?.avatar_path &&
      avatar.validAvatarPath(data.user.id, profile.avatar_path) &&
      process.env.PROFILE_AVATARS_ENABLED === 'true' &&
      (await avatar.avatarBucketIsPrivate())
    ) {
      const { data: signed } = await client.storage
        .from('profile-avatars')
        .createSignedUrl(profile.avatar_path, 300);
      avatarUrl = signed?.signedUrl ?? null;
    }
    return {
      id: data.user.id,
      email: data.user.email ?? '',
      name: profile?.name ?? '',
      phone: profile?.phone ?? null,
      role: profile?.role === 'admin' ? 'admin' : 'user',
      firstName: profile?.first_name ?? '',
      lastName: profile?.last_name ?? '',
      location: profile?.location ?? '',
      avatarUrl,
      emailVerified: !!data.user.email_confirmed_at,
      lastSignInAt: data.user.last_sign_in_at ?? null,
      aal: String(claims.claims.aal ?? 'aal1'),
      updatedAt: profile?.updated_at ?? null,
    };
  }
  async updateProfile(userId: string, changes: ProfileChanges) {
    const fields = profileFields(changes);
    if (
      (fields.first_name !== undefined) !==
      (fields.last_name !== undefined)
    ) {
      const { data, error } = await supabase()
        .from('profiles')
        .select('first_name,last_name')
        .eq('id', userId)
        .maybeSingle();
      if (error || !data)
        throw new ServiceUnavailableException('Profile could not be loaded');
      combineProfileNames(fields, data);
    } else combineProfileNames(fields);
    const updates: Record<string, string | null> = { ...fields };
    updates.updated_at = new Date().toISOString();
    const { data, error } = await supabase()
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('id')
      .maybeSingle();
    if (error?.code === '23514')
      throw new BadRequestException(
        'Profile fields do not meet the account constraints',
      );
    if (error || !data)
      throw new ServiceUnavailableException(
        'Profile could not be saved. Please retry.',
      );
    return { message: 'Profile saved' };
  }
}

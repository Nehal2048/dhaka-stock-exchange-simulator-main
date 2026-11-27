import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { supabase } from '../../config';

// The callback resolves the facade session method at call time, retaining its
// owner/session validation and existing test substitution points.
export class AvatarOperations {
  constructor(
    private readonly session: (
      accessToken: string,
      refreshToken: string,
    ) => Promise<ReturnType<typeof supabase>>,
  ) {}
  async avatarForViewer(viewerId: string, profileId: string) {
    if (viewerId !== profileId)
      throw new ForbiddenException(
        'Trading-profile avatar access is not available',
      );
    if (
      process.env.PROFILE_AVATARS_ENABLED !== 'true' ||
      !(await this.avatarBucketIsPrivate())
    ) {
      throw new ServiceUnavailableException(
        'Private avatar display is not enabled',
      );
    }
    // Read only the avatar path. Do not return the private profile/Auth object.
    const client = supabase();
    const { data, error } = await client
      .from('profiles')
      .select('avatar_path')
      .eq('id', profileId)
      .maybeSingle();
    if (error)
      throw new ServiceUnavailableException(
        'Avatar is temporarily unavailable',
      );
    if (!data?.avatar_path) return { avatarUrl: null, expiresIn: 0 };
    if (!this.validAvatarPath(profileId, data.avatar_path))
      throw new ForbiddenException('Invalid avatar ownership');
    const { data: signed, error: signError } = await client.storage
      .from('profile-avatars')
      .createSignedUrl(data.avatar_path, 300);
    if (signError || !signed?.signedUrl)
      throw new ServiceUnavailableException(
        'Avatar is temporarily unavailable',
      );
    return { avatarUrl: signed.signedUrl, expiresIn: 300 };
  }
  validAvatarPath(userId: string, path: string) {
    return new RegExp(
      `^${userId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
      'i',
    ).test(path);
  }
  async avatarBucketIsPrivate(): Promise<boolean> {
    try {
      const { data, error } =
        await supabase().storage.getBucket('profile-avatars');
      return !error && data?.public === false;
    } catch {
      return false;
    }
  }
  async avatar(
    accessToken: string,
    refreshToken: string,
    image: string,
    mime: string,
  ) {
    if (process.env.PROFILE_AVATARS_ENABLED !== 'true')
      throw new ServiceUnavailableException(
        'Avatar uploads await private Storage setup',
      );
    if (!(await this.avatarBucketIsPrivate()))
      throw new ServiceUnavailableException(
        'Avatar uploads require a private profile-avatars bucket. Contact the simulator owner.',
      );
    const client = await this.session(accessToken, refreshToken);
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) throw new UnauthorizedException();
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image))
      throw new BadRequestException('Invalid image');
    const bytes = Buffer.from(image, 'base64');
    const signatures = {
      'image/jpeg': bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
      'image/png': bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      'image/webp':
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP',
    };
    if (
      !bytes.length ||
      bytes.length > 2 * 1024 * 1024 ||
      !signatures[mime as keyof typeof signatures]
    )
      throw new BadRequestException('Use JPG, PNG or WebP up to 2 MB');
    const ext =
      mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp';
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await client.storage
      .from('profile-avatars')
      .upload(path, bytes, { contentType: mime, upsert: false });
    if (error)
      throw new BadRequestException(
        'Avatar upload failed. Verify Storage policies.',
      );
    const { data, error: saveError } = await supabase()
      .from('profiles')
      .update({ avatar_path: path, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select('id')
      .maybeSingle();
    if (saveError || !data) {
      await client.storage.from('profile-avatars').remove([path]);
      throw new BadRequestException('Avatar not saved');
    }
    return { message: 'Avatar saved' };
  }
  async deleteAvatar(accessToken: string, refreshToken: string) {
    if (
      process.env.PROFILE_AVATARS_ENABLED !== 'true' ||
      !(await this.avatarBucketIsPrivate())
    ) {
      throw new ServiceUnavailableException(
        'Private avatar management is not enabled',
      );
    }
    const client = await this.session(accessToken, refreshToken);
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser();
    if (authError || !user) throw new UnauthorizedException();
    // No caller-supplied owner/path: delete only the session user's persisted key.
    const { data: profile, error } = await supabase()
      .from('profiles')
      .select('avatar_path')
      .eq('id', user.id)
      .maybeSingle();
    if (error || !profile)
      throw new ServiceUnavailableException('Avatar could not be loaded');
    const path = profile.avatar_path;
    if (!path) return { message: 'No avatar to delete' };
    if (!this.validAvatarPath(user.id, path))
      throw new ForbiddenException('Invalid avatar ownership');
    // Compare-and-clear avoids erasing a concurrently saved replacement.
    const { data: cleared, error: clearError } = await supabase()
      .from('profiles')
      .update({ avatar_path: null, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .eq('avatar_path', path)
      .select('id')
      .maybeSingle();
    if (clearError || !cleared)
      throw new BadRequestException('Avatar changed. Reload before deleting.');
    const { error: removeError } = await client.storage
      .from('profile-avatars')
      .remove([path]);
    if (removeError)
      return {
        message: 'Avatar removed from profile; private file cleanup is pending',
        cleanupPending: true,
      };
    return { message: 'Avatar deleted', cleanupPending: false };
  }
}

// Mock-only avatar lifecycle tests. Never loads .env or calls real Supabase.
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const config = require('../dist/config');
const { UserModel } = require('../dist/models/user.model');
const owner = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
const secret = 'fixture-service-secret-never-return';
function fixture(path = null, options = {}) {
  let stored = path;
  const uploaded = [];
  const removed = [];
  const db = {
    from: (table) => {
      assert.equal(table, 'profiles');
      return {
        select: (columns) => {
          assert.equal(columns, 'avatar_path');
          return {
            eq: (column, id) => {
              assert.equal(column, 'id');
              assert.equal(id, owner);
              return {
                maybeSingle: async () => ({
                  data: { avatar_path: stored },
                  error: null,
                }),
              };
            },
          };
        },
        update: (fields) => {
          const chain = {
            eq: (column, value) => {
              if (column === 'id') assert.equal(value, owner);
              if (column === 'avatar_path') assert.equal(value, stored);
              return chain;
            },
            select: () => chain,
            maybeSingle: async () => {
              if (options.saveFails)
                return { data: null, error: { message: secret } };
              stored = fields.avatar_path;
              return { data: { id: owner }, error: null };
            },
          };
          return chain;
        },
      };
    },
    storage: {
      getBucket: async () => ({ data: { public: false }, error: null }),
    },
  };
  config.supabase = () => db;
  const userClient = {
    auth: {
      getUser: async () => ({ data: { user: { id: owner } }, error: null }),
    },
    storage: {
      from: (bucket) => {
        assert.equal(bucket, 'profile-avatars');
        return {
          upload: async (path, bytes, opts) => {
            assert.ok(path.startsWith(owner + '/'));
            assert.equal(opts.upsert, false);
            uploaded.push(path);
            return { error: options.uploadFails ? { message: secret } : null };
          },
          remove: async (paths) => {
            assert.ok(paths.every((p) => p.startsWith(owner + '/')));
            removed.push(...paths);
            return { error: options.removeFails ? { message: secret } : null };
          },
        };
      },
    },
  };
  const model = new UserModel();
  model.session = async () => userClient;
  return { model, uploaded, removed, path: () => stored };
}
async function enabled(run) {
  const old = process.env.PROFILE_AVATARS_ENABLED;
  process.env.PROFILE_AVATARS_ENABLED = 'true';
  try {
    await run();
  } finally {
    if (old === undefined) delete process.env.PROFILE_AVATARS_ENABLED;
    else process.env.PROFILE_AVATARS_ENABLED = old;
  }
}
test('owner upload and replacement use authenticated client, fresh owned UUIDs, no overwrite', () =>
  enabled(async () => {
    const f = fixture();
    await f.model.avatar('access', 'refresh', png, 'image/png');
    const first = f.path();
    await f.model.avatar('access', 'refresh', png, 'image/png');
    assert.notEqual(f.path(), first);
    assert.equal(f.uploaded.length, 2);
    assert.ok(f.model.validAvatarPath(owner, first));
    assert.equal(f.removed.length, 0);
  }));
test('owner deletion uses persisted path and exposes no secret/profile data', () =>
  enabled(async () => {
    const path = owner + '/12345678-1234-4123-8123-123456789abc.png';
    const f = fixture(path);
    const response = await f.model.deleteAvatar('access', 'refresh');
    assert.equal(f.path(), null);
    assert.deepEqual(f.removed, [path]);
    assert.deepEqual(response, {
      message: 'Avatar deleted',
      cleanupPending: false,
    });
    assert.ok(!JSON.stringify(response).includes(secret));
  }));
test('cross-user or traversal persisted paths cannot be deleted', () =>
  enabled(async () => {
    for (const path of [
      other + '/12345678-1234-4123-8123-123456789abc.png',
      owner + '/../secret.png',
      owner + '/file.svg',
    ]) {
      const f = fixture(path);
      await assert.rejects(f.model.deleteAvatar('access', 'refresh'), {
        code: 'forbidden',
      });
      assert.equal(f.removed.length, 0);
      assert.equal(f.path(), path);
    }
  }));
test('unauthenticated upload/deletion fails before mutation', () =>
  enabled(async () => {
    for (const action of ['upload', 'delete']) {
      const f = fixture();
      f.model.session = async () => {
        throw Object.assign(new Error('Unauthorized'), { status: 401 });
      };
      await assert.rejects(
        action === 'upload'
          ? f.model.avatar('bad', 'bad', png, 'image/png')
          : f.model.deleteAvatar('bad', 'bad'),
        { status: 401 },
      );
      assert.equal(f.uploaded.length + f.removed.length, 0);
    }
  }));
test('invalid MIME, signature, base64 and oversized upload rejected without writes', () =>
  enabled(async () => {
    for (const [image, mime] of [
      [png, 'image/svg+xml'],
      ['aGVsbG8=', 'image/png'],
      ['not base64!', 'image/png'],
      [Buffer.alloc(2097153).toString('base64'), 'image/png'],
    ]) {
      const f = fixture();
      await assert.rejects(f.model.avatar('a', 'r', image, mime), {
        code: 'invalidInput',
      });
      assert.equal(f.uploaded.length, 0);
    }
  }));
test('failed save cleans up only new owner object; failed upload does not change profile', () =>
  enabled(async () => {
    const f = fixture(null, { saveFails: true });
    await assert.rejects(
      f.model.avatar('a', 'r', png, 'image/png'),
      /Avatar not saved/,
    );
    assert.deepEqual(f.removed, f.uploaded);
    const g = fixture(null, { uploadFails: true });
    await assert.rejects(
      g.model.avatar('a', 'r', png, 'image/png'),
      (e) => !e.message.includes(secret),
    );
    assert.equal(g.path(), null);
  }));
test('deletion reports pending cleanup honestly without returning Storage error secrets', () =>
  enabled(async () => {
    const f = fixture(owner + '/12345678-1234-4123-8123-123456789abc.png', {
      removeFails: true,
    });
    const result = await f.model.deleteAvatar('a', 'r');
    assert.equal(result.cleanupPending, true);
    assert.equal(f.path(), null);
    assert.ok(!JSON.stringify(result).includes(secret));
  }));
test('concurrent profile change prevents deletion', () =>
  enabled(async () => {
    const f = fixture(owner + '/12345678-1234-4123-8123-123456789abc.png', {
      saveFails: true,
    });
    await assert.rejects(
      f.model.deleteAvatar('a', 'r'),
      /Reload before deleting/,
    );
    assert.equal(f.removed.length, 0);
  }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
function fixture() {
  let index = 0,
    reloads = 0,
    confirmed = true;
  const values = [],
    calls = [],
    revoked = [],
    cleanups = [];
  let objectCount = 0;
  let getProfile = async () => ({
    avatarUrl: "https://example.invalid/private-picture.png",
  });
  let update = async () => ({ message: "Profile saved" }),
    avatar = async () => ({ message: "Avatar saved" }),
    remove = async () => ({ message: "Avatar deleted" });
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const hooks = {
    useRef(initial) {
      const i = index++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useEffect(effect) {
      const i = index++;
      if (!(i in values)) {
        values[i] = true;
        cleanups.push(effect());
      }
    },
    useState(initial) {
      const i = index++;
      if (!(i in values)) values[i] = initial;
      return [
        values[i],
        (v) => {
          values[i] = typeof v === "function" ? v(values[i]) : v;
        },
      ];
    },
  };
  class FormDataFixture {
    constructor(fields) {
      this.fields = fields;
    }
    get(name) {
      return this.fields[name] ?? null;
    }
  }
  const feature = loadFeature(
    path.join(__dirname, "../app/profile/edit/page.tsx"),
    (name) => {
      if (name === "react") return hooks;
      if (name === "next/image") return { default: "img" };
      if (name === "../private-avatar") return { PrivateAvatar: "img" };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "../profile-shell")
        return {
          ProfileShell: "shell",
          button: "button",
          card: "card",
          input: "input",
        };
      if (name === "@/lib/profile-api")
        return {
          profileApi: {
            get: async () => {
              calls.push({ action: "get" });
              return getProfile();
            },
            update: async (fields) => {
              calls.push({ action: "update", fields });
              return update();
            },
            avatar: async (file) => {
              calls.push({ action: "avatar", file });
              return avatar();
            },
            deleteAvatar: async () => {
              calls.push({ action: "delete" });
              return remove();
            },
          },
        };
      return undefined;
    },
    {
      FormData: FormDataFixture,
      window: { confirm: () => confirmed },
      URL: {
        createObjectURL: () => `blob:test-${++objectCount}`,
        revokeObjectURL: (url) => revoked.push(url),
      },
      Error,
    },
  );
  const render = () => {
    index = 0;
    return feature.default().props.children(
      {
        name: "Test Account",
        email: "test@example.invalid",
        avatarUrl: null,
        firstName: "Test",
        lastName: "Account",
        phone: null,
        location: "Dhaka",
      },
      async () => {
        reloads++;
      },
    );
  };
  const nodes = (n) =>
    !n || typeof n !== "object"
      ? []
      : [n, ...[n.props?.children].flat(Infinity).flatMap(nodes)];
  const text = (n) =>
    typeof n === "string"
      ? n
      : n?.props
        ? [n.props.children].flat(Infinity).map(text).join("")
        : "";
  const find = (tree, type, label) => {
    const n = nodes(tree).find(
      (n) => n.type === type && (!label || text(n).includes(label)),
    );
    assert.ok(n, `Missing ${type} ${label}`);
    return n;
  };
  return {
    render,
    revoked,
    cleanup: () => cleanups.forEach((fn) => fn?.()),
    set getProfile(fn) {
      getProfile = fn;
    },
    text,
    find,
    calls,
    get reloads() {
      return reloads;
    },
    set confirmed(v) {
      confirmed = v;
    },
    set update(fn) {
      update = fn;
    },
    set avatar(fn) {
      avatar = fn;
    },
    set remove(fn) {
      remove = fn;
    },
    fileInput: (tree) =>
      nodes(tree).find((n) => n.type === "input" && n.props.type === "file"),
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
const fields = {
  firstName: "  Test  ",
  lastName: "Account",
  phone: "",
  location: "Dhaka",
};
async function save(f, values = fields) {
  f.find(f.render(), "form").props.onSubmit({
    preventDefault() {},
    currentTarget: values,
  });
  await flush();
}
test("profile save keeps normalized names, empty-phone clearing payload and reload", async () => {
  const f = fixture();
  await save(f);
  assert.deepEqual(
    { ...f.calls[0].fields },
    {
      firstName: "Test",
      lastName: "Account",
      phone: "",
      location: "Dhaka",
    },
  );
  assert.equal(f.reloads, 1);
  assert.match(f.text(f.render()), /Profile saved/);
});
test("combined-name feedback blocks requests above 100 characters", async () => {
  const f = fixture();
  await save(f, {
    ...fields,
    firstName: "a".repeat(60),
    lastName: "b".repeat(40),
  });
  assert.equal(f.calls.length, 0);
  assert.match(f.text(f.render()), /at most 100/);
});
test("profile API failure restores controls and displays original error", async () => {
  const f = fixture();
  f.update = async () => {
    throw new Error("Profile unavailable");
  };
  await save(f);
  assert.match(f.text(f.render()), /Profile unavailable/);
  assert.equal(
    f.find(f.render(), "button", "Save profile").props.disabled,
    false,
  );
  assert.equal(f.reloads, 0);
});
test("invalid image type or size never reaches upload API", async () => {
  for (const file of [
    { type: "image/svg+xml", size: 10 },
    { type: "image/png", size: 2097153 },
  ]) {
    const f = fixture();
    f.fileInput(f.render()).props.onChange({ target: { files: [file] } });
    await flush();
    assert.equal(f.calls.length, 0);
    assert.match(f.text(f.render()), /up to 2 MB/);
  }
});
function select(f) {
  f.fileInput(f.render()).props.onChange({
    target: { files: [{ type: "image/png", size: 20 }], value: "test.png" },
  });
}
test("selection previews locally and cancellation makes no upload request", async () => {
  const f = fixture();
  select(f);
  assert.equal(f.calls.length, 0);
  assert.equal(f.find(f.render(), "img").props.src, "blob:test-1");
  f.find(f.render(), "button", "Cancel selection").props.onClick();
  assert.equal(f.calls.length, 0);
  assert.equal(f.revoked[0], "blob:test-1");
});
test("cancelling Save Picture confirmation retains preview without Storage writes", async () => {
  const f = fixture();
  select(f);
  f.confirmed = false;
  f.find(f.render(), "button", "Save Picture").props.onClick();
  await flush();
  assert.equal(f.calls.length, 0);
  assert.match(f.text(f.render()), /New picture preview/);
});
test("explicit save exposes loading then fetches and displays a fresh private picture URL", async () => {
  const f = fixture();
  select(f);
  let finish;
  f.avatar = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  f.find(f.render(), "button", "Save Picture").props.onClick();
  assert.equal(f.fileInput(f.render()).props.disabled, true);
  finish({ message: "Avatar saved" });
  await flush();
  assert.equal(f.calls.map((c) => c.action).join(","), "avatar,get");
  assert.match(f.text(f.render()), /Picture saved/);
  assert.equal(
    f.find(f.render(), "img").props.src,
    "https://example.invalid/private-picture.png",
  );
  assert.match(f.text(f.render()), /Replace picture/);
  assert.equal(f.revoked[0], "blob:test-1");
});
test("upload error retains local selection for correction or retry", async () => {
  const f = fixture();
  select(f);
  f.avatar = async () => {
    throw new Error("Upload failed");
  };
  f.find(f.render(), "button", "Save Picture").props.onClick();
  await flush();
  assert.match(f.text(f.render()), /Upload failed/);
  assert.equal(f.find(f.render(), "img").props.src, "blob:test-1");
});
test("saved upload with unavailable signed URL reports display failure without uploading again", async () => {
  const f = fixture();
  select(f);
  f.getProfile = async () => {
    throw new Error("temporarily unavailable");
  };
  f.find(f.render(), "button", "Save Picture").props.onClick();
  await flush();
  assert.match(
    f.text(f.render()),
    /Picture saved, but it could not be displayed/,
  );
  assert.equal(f.calls.filter((c) => c.action === "avatar").length, 1);
});
test("preview URLs are released when selections change and on unmount", () => {
  const f = fixture();
  select(f);
  select(f);
  assert.equal(f.revoked[0], "blob:test-1");
  f.cleanup();
  assert.equal(f.revoked[1], "blob:test-2");
});
test("avatar cancellation performs no request", async () => {
  const f = fixture();
  f.confirmed = false;
  await f.find(f.render(), "button", "Remove picture").props.onClick();
  assert.equal(f.calls.length, 0);
});
test("avatar removal reports pending file cleanup and refreshes profile", async () => {
  const f = fixture();
  f.remove = async () => ({ cleanupPending: true });
  await f.find(f.render(), "button", "Remove picture").props.onClick();
  await flush();
  assert.match(f.text(f.render()), /cleanup is still pending/);
  assert.equal(f.reloads, 1);
});
test("avatar removal failure preserves accurate error feedback", async () => {
  const f = fixture();
  f.remove = async () => {
    throw new Error("Avatar changed. Reload before deleting.");
  };
  await f.find(f.render(), "button", "Remove picture").props.onClick();
  await flush();
  assert.match(f.text(f.render()), /Avatar changed/);
  assert.equal(f.reloads, 0);
});

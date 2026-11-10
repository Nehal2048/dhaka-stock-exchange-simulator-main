"use client";
import Image from "next/image";
import { PrivateAvatar } from "../private-avatar";
import { useRef } from "react";
import { ProfileShell, button, card, input } from "../profile-shell";
import { useProfileEditor } from "./use-profile-editor";
export default function EditProfilePage() {
  const {
    message,
    error,
    pending,
    deleting,
    uploading,
    save,
    selectAvatar,
    savePicture,
    cancelSelection,
    selectedFile,
    previewUrl,
    previewFailed,
    setPreviewFailed,
    savedAvatarUrl,
    pictureRefreshFailed,
    refreshPicture,
    deleteAvatar,
  } = useProfileEditor();
  const fileInput = useRef<HTMLInputElement>(null);
  async function confirmDeleteAvatar(reload: () => Promise<void>) {
    if (pending) return;
    if (
      !window.confirm(
        "Remove your current avatar? Older avatars retained after replacements will not be deleted.",
      )
    )
      return;
    await deleteAvatar(reload);
  }
  return (
    <ProfileShell
      title="Edit profile"
      description="Update your name, phone, location and picture."
    >
      {(user, reload) => {
        const currentAvatar =
          savedAvatarUrl !== undefined ? savedAvatarUrl : user.avatarUrl;
        return (
          <>
            <p role="status" className="text-success">
              {message}
            </p>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save(new FormData(e.currentTarget), reload);
              }}
              className={`${card} space-y-5`}
            >
              <div className="grid gap-5 sm:grid-cols-2">
                {[
                  ["firstName", "First name", user.firstName],
                  ["lastName", "Last name", user.lastName],
                  ["phone", "Bangladeshi mobile number", user.phone || ""],
                  ["location", "Location", user.location],
                ].map(([name, label, value]) => (
                  <label key={name} className="space-y-2 text-sm">
                    <span className="block">{label}</span>
                    <input
                      className={input}
                      name={name}
                      defaultValue={value}
                      maxLength={name === "location" ? 120 : 60}
                      autoComplete={
                        name === "firstName"
                          ? "given-name"
                          : name === "lastName"
                            ? "family-name"
                            : name === "phone"
                              ? "tel"
                              : "address-level2"
                      }
                    />
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted">
                Saving first and last names also updates your existing display
                name (100 characters combined).
              </p>
              <button disabled={pending} className={button}>
                {pending ? "Saving…" : "Save profile"}
              </button>
            </form>
            <section
              className={`${card} profile-picture-editor`}
              aria-busy={uploading || deleting}
            >
              <h2 className="font-semibold">Private avatar</h2>
              <p className="my-3 text-sm text-muted">
                Choose JPG, PNG or WebP up to 2 MB. Selection stays on this
                device until you confirm Save Picture.
              </p>
              <div className="picture-previews">
                <figure>
                  {currentAvatar ? (
                    <PrivateAvatar
                      key={currentAvatar}
                      src={currentAvatar}
                      alt="Current profile picture"
                      width={128}
                      height={128}
                      className="picture-image"
                    />
                  ) : (
                    <div
                      className="picture-placeholder"
                      aria-label="No profile picture"
                    >
                      {(user.name || user.email).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <figcaption className="mt-2 text-sm text-muted">
                    {currentAvatar ? "Current picture" : "No profile picture"}
                  </figcaption>
                </figure>
                {previewUrl && (
                  <figure>
                    <Image
                      unoptimized
                      src={previewUrl}
                      alt="Selected picture preview"
                      width={128}
                      height={128}
                      className="picture-image"
                      onError={() => setPreviewFailed(true)}
                    />
                    <figcaption className="mt-2 text-sm text-muted">
                      New picture preview · not saved
                    </figcaption>
                  </figure>
                )}
              </div>
              {previewFailed && (
                <p role="alert" className="mt-3 text-danger">
                  This image could not be previewed. Choose a valid JPG, PNG or
                  WebP.
                </p>
              )}
              <label htmlFor="profile-picture-file" className="sr-only">
                Choose avatar
              </label>
              <input
                ref={fileInput}
                id="profile-picture-file"
                className="sr-only"
                tabIndex={-1}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={pending}
                onChange={(e) => {
                  selectAvatar(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {pictureRefreshFailed && (
                <button
                  type="button"
                  className="mt-3 rounded-lg border border-border-strong px-3 py-2"
                  disabled={pending}
                  onClick={() => void refreshPicture()}
                >
                  Retry Picture
                </button>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  className={button}
                  disabled={pending}
                  onClick={() => fileInput.current?.click()}
                >
                  {currentAvatar ? "Replace picture" : "Upload picture"}
                </button>
                {selectedFile && (
                  <>
                    <button
                      type="button"
                      className={button}
                      disabled={pending || previewFailed}
                      onClick={() => {
                        if (
                          !window.confirm(
                            "Save this picture to your profile? This uploads the selected image to private Storage.",
                          )
                        )
                          return;
                        void savePicture();
                      }}
                    >
                      {uploading ? "Saving picture…" : "Save Picture"}
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-border-strong px-4 py-2"
                      disabled={pending}
                      onClick={cancelSelection}
                    >
                      Cancel selection
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => confirmDeleteAvatar(reload)}
                  className="rounded-lg border border-danger-border px-4 py-2 text-danger disabled:opacity-50"
                >
                  {deleting ? "Removing picture…" : "Remove picture"}
                </button>
              </div>
              <p className="mt-3 text-sm text-muted">
                Replacing or removing your picture updates your profile.
                Previously uploaded images may remain in private storage.
              </p>
            </section>
          </>
        );
      }}
    </ProfileShell>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { profileApi } from "@/lib/profile-api";
export function useProfileEditor() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [pictureRefreshFailed, setPictureRefreshFailed] = useState(false);
  const [savedAvatarUrl, setSavedAvatarUrl] = useState<
    string | null | undefined
  >(undefined);
  const objectUrl = useRef<string | null>(null);
  const uploadLock = useRef(false);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );
  function clearSelection() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setSelectedFile(null);
    setPreviewUrl(null);
    setPreviewFailed(false);
  }
  function cancelSelection() {
    if (!pending) clearSelection();
  }
  function selectAvatar(file?: File) {
    if (!file || pending) return;
    clearSelection();
    setError("");
    setMessage("");
    if (
      file.size > 2 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setError("Choose JPG, PNG or WebP up to 2 MB");
      return;
    }
    objectUrl.current = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(objectUrl.current);
  }
  async function refreshPicture() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const profile = await profileApi.get();
      if (!profile.avatarUrl) throw new Error("Picture unavailable");
      setSavedAvatarUrl(profile.avatarUrl);
      setPictureRefreshFailed(false);
    } catch {
      setPictureRefreshFailed(true);
      setError(
        "Your picture could not load. Please retry; no upload was made.",
      );
    } finally {
      setPending(false);
    }
  }

  async function save(data: FormData, reload: () => Promise<void>) {
    if (pending) return;
    const firstName = String(data.get("firstName") ?? "").trim();
    const lastName = String(data.get("lastName") ?? "").trim();
    if ([...`${firstName} ${lastName}`.trim()].length > 100) {
      setError("First and last names together must be at most 100 characters");
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await profileApi.update({
        firstName,
        lastName,
        phone: String(data.get("phone")),
        location: String(data.get("location")),
      });
      setMessage(result.message);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Profile not saved");
    } finally {
      setPending(false);
    }
  }
  async function savePicture() {
    if (!selectedFile || pending || previewFailed || uploadLock.current) return;
    uploadLock.current = true;
    setPending(true);
    setUploading(true);
    setError("");
    setMessage("");
    try {
      await profileApi.avatar(selectedFile);
      clearSelection();
      setMessage("Picture saved.");
      try {
        const profile = await profileApi.get();
        setSavedAvatarUrl(profile.avatarUrl);
        setPictureRefreshFailed(false);
        if (!profile.avatarUrl) {
          setPictureRefreshFailed(true);
          setError(
            "Picture saved, but it could not be displayed. Retry Picture; do not upload again.",
          );
        }
      } catch {
        setPictureRefreshFailed(true);
        setError(
          "Picture saved, but it could not be displayed. Retry Picture; do not upload again.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      uploadLock.current = false;
      setUploading(false);
      setPending(false);
    }
  }
  async function deleteAvatar(reload: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setDeleting(true);
    setError("");
    setMessage("");
    try {
      const result = await profileApi.deleteAvatar();
      clearSelection();
      setSavedAvatarUrl(null);
      setPictureRefreshFailed(false);
      setMessage(
        result.cleanupPending
          ? "Avatar removed from your profile. The private file could not be deleted; cleanup is still pending."
          : result.message,
      );
      await reload();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Avatar could not be deleted. Reload your profile before retrying.",
      );
    } finally {
      setDeleting(false);
      setPending(false);
    }
  }
  return {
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
    pictureRefreshFailed,
    savedAvatarUrl,
    refreshPicture,
    deleteAvatar,
  };
}

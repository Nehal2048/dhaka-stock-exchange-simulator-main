"use client";
import { useEffect, useRef, useState } from "react";
import { profileApi } from "@/lib/profile-api";

// The existing backend signs avatars for 300 seconds. Renew before expiry,
// only while visible; a broken image gets one automatic recovery attempt.
export function usePrivateAvatar(source: string) {
  const [picture, setPicture] = useState({ src: source, revision: 0 });
  const [failed, setFailed] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const control = useRef({
    source,
    attempts: 0,
    busy: false,
    mounted: true,
    expires: 0,
    generation: 0,
  });
  async function renew(manual = false) {
    const c = control.current;
    if (c.busy || !c.mounted || (!manual && c.attempts >= 1)) return;
    if (manual) c.attempts = 0;
    c.attempts++;
    c.busy = true;
    const generation = c.generation;
    setRenewing(true);
    try {
      const profile = await profileApi.get();
      if (!c.mounted || generation !== c.generation) return;
      if (!profile.avatarUrl) throw new Error("Picture unavailable");
      c.expires = Date.now() + 240000;
      setPicture((p) => ({
        src: profile.avatarUrl!,
        revision: p.revision + 1,
      }));
      setFailed(false);
    } catch {
      if (c.mounted && generation === c.generation) setFailed(true);
    } finally {
      c.busy = false;
      if (c.mounted) setRenewing(false);
    }
  }
  useEffect(() => {
    const c = control.current;
    c.mounted = true;
    c.expires = Date.now() + 240000;
    return () => {
      c.mounted = false;
      c.generation++;
    };
  }, []);
  useEffect(() => {
    const c = control.current;
    if (c.source !== source) {
      c.source = source;
      c.attempts = 0;
      c.generation++;
      c.expires = Date.now() + 240000;
      setPicture((p) => ({ src: source, revision: p.revision + 1 }));
      setFailed(false);
    }
  }, [source]);
  useEffect(() => {
    if (failed) return;
    const check = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() >= control.current.expires
      )
        void renew();
    };
    const timer = setTimeout(
      check,
      Math.max(0, control.current.expires - Date.now()),
    );
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
    // renew reads the current attempt budget and never depends on render state.
  }, [picture.revision, failed]);
  return {
    ...picture,
    failed,
    renewing,
    loaded: () => {
      control.current.attempts = 0;
    },
    imageFailed: () => {
      if (control.current.attempts >= 1) setFailed(true);
      else void renew();
    },
    retry: () => void renew(true),
  };
}

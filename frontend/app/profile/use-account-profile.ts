"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, type User } from "@/lib/api";
import { profileApi } from "@/lib/profile-api";
export function useAccountProfile() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  async function load() {
    try {
      setUser(await profileApi.get());
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.replace("/login");
      setError(e instanceof Error ? e.message : "Unable to load profile");
    }
  }
  useEffect(() => {
    let active = true;
    profileApi
      .get()
      .then((u) => {
        if (active) setUser(u);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        setError(e instanceof Error ? e.message : "Unable to load profile");
      });
    return () => {
      active = false;
    };
  }, [router]);

  return { user, error, load };
}

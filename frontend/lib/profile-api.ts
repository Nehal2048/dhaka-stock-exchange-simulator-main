import {
  captureSession,
  acceptSession,
  sessionIsCurrent,
} from "./session-lifecycle";
import { ApiError, request, token, type User } from "./api";
export type ProfileChanges = {
  firstName?: string;
  lastName?: string;
  name?: string;
  phone?: string | null;
  location?: string;
};
export function saveSession(data: {
  accessToken: string;
  refreshToken: string;
}) {
  return acceptSession(captureSession(), data);
}
let refreshPending: Promise<void> | null = null;
export async function profileRequest<T>(
  path: string,
  body?: object,
  method?: "GET" | "POST" | "PATCH" | "PUT",
  signal?: AbortSignal,
): Promise<T> {
  const initiatingSession = captureSession();
  try {
    return await request<T>(path, body, method, signal);
  } catch (error) {
    signal?.throwIfAborted();
    if (!sessionIsCurrent(initiatingSession))
      throw new ApiError(
        "Session request superseded. Reload before continuing.",
        0,
      );
    const refreshToken = localStorage.getItem("dse.refreshToken");
    if (!(error instanceof ApiError) || error.status !== 401 || !refreshToken)
      throw error;
    if (!refreshPending) {
      const ticket = captureSession();
      refreshPending = request<{ accessToken: string; refreshToken: string }>(
        "/auth/refresh",
        { refreshToken },
      )
        .then((session) => {
          // Logout or another authenticated session supersedes this pending refresh.
          // Never let a late response restore cleared credentials or replace a newer session.
          if (localStorage.getItem("dse.refreshToken") !== refreshToken) {
            if (localStorage.getItem("dse.refreshToken") && token.get())
              throw new ApiError(
                "Your session changed. Reload your account before continuing.",
                0,
              );
            throw new ApiError("Please log in", 401);
          }
          if (!acceptSession(ticket, session, false))
            throw new ApiError(
              "Session request superseded. Please log in again.",
              401,
            );
        })
        .finally(() => {
          refreshPending = null;
        });
    }
    await refreshPending;
    signal?.throwIfAborted();
    if (!sessionIsCurrent(initiatingSession))
      throw new ApiError(
        "Session request superseded. Reload before continuing.",
        0,
      );
    const nextBody =
      body && "refreshToken" in body
        ? { ...body, refreshToken: localStorage.getItem("dse.refreshToken") }
        : body;
    return request<T>(path, nextBody, method, signal);
  }
}
export interface SecurityStatus {
  factors: { id: string; status: string; friendly_name?: string }[];
  assurance: { currentLevel: string; nextLevel: string } | null;
}
export interface AuthenticatorRemoval {
  removed: boolean;
  reauthenticationRequired: boolean;
  session: { accessToken: string; refreshToken: string } | null;
  status: SecurityStatus | null;
  message: string;
}
export const profileApi = {
  get: () => profileRequest<User>("/profile"),
  update: (changes: ProfileChanges) =>
    profileRequest<{ message: string }>("/profile", changes, "PATCH"),
  security: <T = SecurityStatus>(
    action: string = "status",
    factorId?: string,
    code?: string,
  ) =>
    profileRequest<T>("/profile/security", {
      action,
      factorId,
      code,
      refreshToken: localStorage.getItem("dse.refreshToken"),
    }),
  removeAuthenticator: (factorId: string) =>
    profileRequest<AuthenticatorRemoval>("/profile/security", {
      action: "unenroll",
      factorId,
      refreshToken: localStorage.getItem("dse.refreshToken"),
    }),
  email: (email: string) =>
    profileRequest<{ message: string }>("/profile/email", {
      email,
      refreshToken: localStorage.getItem("dse.refreshToken"),
    }),
  deleteAvatar: () =>
    profileRequest<{ message: string; cleanupPending?: boolean }>(
      "/profile/avatar/delete",
      {
        refreshToken: localStorage.getItem("dse.refreshToken"),
      },
    ),
  avatar: async (file: File) => {
    await profileRequest<User>("/profile");
    const body = new FormData();
    body.set("image", file);
    body.set("refreshToken", localStorage.getItem("dse.refreshToken") ?? "");
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"}/profile/avatar`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token.get()}` },
        body,
      },
    );
    const data = await response.json();
    if (!response.ok)
      throw new ApiError(
        data.message ?? "Avatar upload failed",
        response.status,
      );
    return data as { message: string };
  },
};

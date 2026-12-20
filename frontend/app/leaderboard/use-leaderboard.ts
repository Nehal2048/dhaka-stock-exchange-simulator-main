import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, token } from "@/lib/api";
import { leaderboardApi, type Leaderboard, type LeaderboardSort } from "@/lib/leaderboard-api";
import { captureSession, sessionIsCurrent } from "@/lib/session-lifecycle";

const refreshInterval = 60_000;
type State = {
  result: Leaderboard | null;
  error: string | null;
  pending: boolean;
  restricted: boolean;
};
const initial: State = { result: null, pending: true, error: null, restricted: false };

export function useLeaderboard(sort: LeaderboardSort) {
  const [state, setState] = useState(initial);
  const refresh = useRef<() => void>(() => {});
  const router = useRouter();

  useEffect(() => {
    let session = captureSession();
    let request: AbortController | undefined;
    let timer: number | undefined;
    let due = 0;
    let stopped = false;
    let denied = false;

    function clearTimer() {
      window.clearTimeout(timer);
      timer = undefined;
    }

    function schedule() {
      clearTimer();
      if (stopped || denied || request || document.hidden) return;
      timer = window.setTimeout(() => void load(), Math.max(0, due - Date.now()));
    }

    function signIn() {
      denied = true;
      setState({ ...initial, pending: false, error: "Sign in to view the leaderboard." });
      router.replace("/login");
    }

    async function load() {
      if (stopped || denied || request || document.hidden) return;
      clearTimer();
      if (!sessionIsCurrent(session)) resetSession();
      if (!session.authenticated) {
        signIn();
        return;
      }

      const controller = new AbortController();
      const ticket = session;
      request = controller;
      setState(current => ({ ...current, pending: true }));
      try {
        const result = await leaderboardApi.get(sort, controller.signal);
        if (!stopped && !controller.signal.aborted && sessionIsCurrent(ticket)) {
          setState({ result, error: null, pending: false, restricted: false });
        }
      } catch (error) {
        if (stopped || controller.signal.aborted || !sessionIsCurrent(ticket)) return;
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 401) {
          localStorage.removeItem("dse.refreshToken");
          token.clear();
          signIn();
        } else if (status === 403) {
          denied = true;
          setState({ ...initial, pending: false, restricted: true,
            error: "Your account cannot access the leaderboard." });
        } else {
          setState(current => ({ ...current, pending: false,
            error: status === 400 ? "The ranking request was rejected. Try again." :
              current.result ? "Refresh failed. Showing the previous calculation." :
                "The leaderboard is temporarily unavailable. Try again." }));
        }
      } finally {
        if (request === controller) {
          request = undefined;
          if (!stopped && !sessionIsCurrent(ticket) && !denied) resetSession();
          else due = Date.now() + refreshInterval;
          schedule();
        }
      }
    }

    function resetSession() {
      clearTimer();
      request?.abort();
      request = undefined;
      denied = false;
      session = captureSession();
      due = 0;
      setState(initial);
    }

    function onStorage(event: StorageEvent) {
      if ((event.key === null || event.key === "dse.session.revision" || event.key === "dse.accessToken")
          && !sessionIsCurrent(session)) {
        resetSession();
        schedule();
      }
    }

    function onVisibility() {
      if (!sessionIsCurrent(session) && !denied) resetSession();
      schedule();
    }

    refresh.current = () => void load();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("storage", onStorage);
    schedule();
    return () => {
      stopped = true;
      request?.abort();
      clearTimer();
      refresh.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
    };
  }, [router, sort]);

  return { ...state, refresh: () => refresh.current() };
}

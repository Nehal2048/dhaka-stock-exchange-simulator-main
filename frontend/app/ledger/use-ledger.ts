"use client";
import { useEffect, useState } from "react";
import {
  ledgerApi,
  type LedgerFilter,
  type LedgerResponse,
} from "../../lib/ledger-api";
import { captureSession, sessionIsCurrent } from "../../lib/session-lifecycle";
export function useLedger(filter: LedgerFilter) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    key: string;
    data: LedgerResponse | null;
    error: string;
  }>({ key: "", data: null, error: "" });
  const key = JSON.stringify(filter);
  useEffect(() => {
    let active = true;
    const ticket = captureSession();
    const invalidate = (event: StorageEvent) => {
      if (
        !event.key ||
        ["dse.accessToken", "dse.session.revision"].includes(event.key)
      ) {
        active = false;
        setState({ key: "", data: null, error: "" });
        setRevision((value) => value + 1);
      }
    };
    window.addEventListener("storage", invalidate);
    ledgerApi
      .getLedger(JSON.parse(key))
      .then((data) => {
        if (active && sessionIsCurrent(ticket))
          setState({ key, data, error: "" });
      })
      .catch((error) => {
        if (active)
          setState({
            key,
            data: null,
            error: sessionIsCurrent(ticket)
              ? error instanceof Error
                ? error.message
                : "Ledger unavailable"
              : "Session changed. Reload your ledger.",
          });
      });
    return () => {
      active = false;
      window.removeEventListener("storage", invalidate);
    };
  }, [key, revision]);
  // Do not render the previous filter's records during the next request.
  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : "",
    retry: () => {
      setState({ key: "", data: null, error: "" });
      setRevision((value) => value + 1);
    },
  };
}

export function useLedgerRecord(id: string | null) {
  const [state, setState] = useState<{
    id: string | null;
    data: import("../../lib/ledger-api").LedgerRecord | null;
    error: string;
  }>({ id: null, data: null, error: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!id) return;
    let active = true;
    const ticket = captureSession();
    const clear = (event: StorageEvent) => {
      if (
        !event.key ||
        ["dse.accessToken", "dse.session.revision"].includes(event.key)
      ) {
        active = false;
        setState({ id: null, data: null, error: "" });
      }
    };
    window.addEventListener("storage", clear);
    ledgerApi
      .getRecord(id)
      .then((data) => {
        if (active && sessionIsCurrent(ticket))
          setState({ id, data, error: "" });
      })
      .catch((error) => {
        if (active)
          setState({
            id,
            data: null,
            error:
              sessionIsCurrent(ticket) && error instanceof Error
                ? error.message
                : "Session changed. Reload record details.",
          });
      });
    return () => {
      active = false;
      window.removeEventListener("storage", clear);
    };
  }, [id, revision]);
  return {
    data: state.id === id ? state.data : null,
    error: state.id === id ? state.error : "",
    retry: () => {
      setState({ id: null, data: null, error: "" });
      setRevision((n) => n + 1);
    },
  };
}

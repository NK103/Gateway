"use client";
import { useCallback, useSyncExternalStore } from "react";

const EVENT = "gateway:storage";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** JSON value persisted in localStorage, synchronised across components and tabs. */
export function useStored<T>(key: string, fallback: T): [T, (v: T | null) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => null,
  );
  let value = fallback;
  if (raw) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
  }
  const set = useCallback(
    (v: T | null) => {
      if (v === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(v));
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set];
}

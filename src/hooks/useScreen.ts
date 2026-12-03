"use client";
import { useEffect, useState } from "react";

/** Size of an element by id, tracked with ResizeObserver. */
function useElementHeight(id: string, fallback: () => number) {
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = document.getElementById(id);
    const f = () => setH(el ? el.getBoundingClientRect().height : fallback());
    f();
    if (!el) return;
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return h;
}

/** Height of the phone screen (the whole viewport on a phone, the device frame on desktop). */
export function useScreenHeight() {
  const h = useElementHeight("gw-screen", () => window.innerHeight);
  return h || 800;
}

/** Height of the bottom tab bar, including the home-indicator area. */
export function useTabBarHeight() {
  return useElementHeight("gw-tabbar", () => 66) || 66;
}

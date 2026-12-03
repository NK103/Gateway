"use client";
import { AnimatePresence, motion } from "motion/react";
import { BellRing, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Tone = "info" | "success" | "attention";
interface ToastItem {
  id: number;
  title: string;
  body?: string;
  tone: Tone;
}

const Ctx = createContext<{ push: (t: Omit<ToastItem, "id">) => void }>({ push: () => {} });

export function useToast() {
  return useContext(Ctx);
}

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (t: Omit<ToastItem, "id">) => {
      const id = ++seq;
      setItems((x) => [...x.slice(-2), { ...t, id }]);
      setTimeout(() => dismiss(id), t.tone === "attention" ? 9000 : 5000);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ push }), [push]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 z-[150] flex flex-col items-center gap-2 px-3" style={{ top: "calc(var(--safe-top) + 8px)" }} aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-white/90 p-3.5 pr-2 shadow-float ring-1 ring-black/5 backdrop-blur-xl"
              role="status"
            >
              <span
                className={
                  "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full " +
                  (t.tone === "attention" ? "bg-warn-soft text-warn" : t.tone === "success" ? "bg-go-soft text-go" : "bg-accent-soft text-accent")
                }
              >
                {t.tone === "attention" ? <BellRing size={16} /> : t.tone === "success" ? <CheckCircle2 size={16} /> : <Info size={16} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold tracking-tight">{t.title}</p>
                {t.body && <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.body}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} className="rounded-full p-1.5 text-faint hover:bg-fill hover:text-ink" aria-label="Dismiss">
                <X size={15} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

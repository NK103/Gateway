"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { scanFromCamera } from "@/lib/barcode";

/** Full-screen camera viewfinder that reads boarding-pass barcodes on-device. */
export function CameraScanner({ open, onClose, onResult }: { open: boolean; onClose: () => void; onResult: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !video.current) return;
    setError(null);
    let stop: (() => void) | null = null;
    let done = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser can't use the camera. Upload a photo or screenshot of your pass instead.");
      return;
    }
    scanFromCamera(video.current, (text) => {
      if (done) return;
      done = true;
      stop?.();
      onResult(text);
    })
      .then((s) => {
        stop = s;
        if (done) s();
      })
      .catch((e: Error) =>
        setError(
          e.name === "NotAllowedError"
            ? "Camera access was declined. You can allow it in your browser settings, or upload a photo instead."
            : e.name === "NotFoundError"
              ? "No camera was found on this device. Upload a photo or screenshot of your pass instead."
              : "The camera couldn't be started. Upload a photo or screenshot of your pass instead.",
        ),
      );
    return () => {
      done = true;
      stop?.();
    };
  }, [open, onResult]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[120] bg-black text-white">
          <video ref={video} className="absolute inset-0 h-full w-full object-cover" playsInline muted />
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative h-[190px] w-[84%] rounded-[22px] shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
              {["top-0 left-0 border-t-4 border-l-4 rounded-tl-[22px]", "top-0 right-0 border-t-4 border-r-4 rounded-tr-[22px]", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-[22px]", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-[22px]"].map((c) => (
                <span key={c} className={`absolute size-9 border-white ${c}`} />
              ))}
              <motion.span
                className="absolute inset-x-4 h-0.5 rounded-full bg-accent shadow-[0_0_12px_2px_rgba(10,108,255,0.8)]"
                animate={{ top: ["12%", "88%", "12%"] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
          </div>
          <div className="absolute inset-x-0 px-6 text-center" style={{ top: "calc(var(--safe-top) + 16px)" }}>
            <p className="text-[17px] font-semibold">Scan your boarding pass</p>
            <p className="mt-1 text-[13.5px] text-white/70">Fit the barcode inside the frame. Paper, PDF on another screen or a wallet pass all work.</p>
          </div>
          {error && (
            <div className="absolute inset-x-5 bottom-36 rounded-2xl bg-white/12 p-4 text-[14px] leading-snug backdrop-blur-xl">{error}</div>
          )}
          <div className="absolute inset-x-0 flex justify-center" style={{ bottom: "calc(var(--safe-bottom) + 40px)" }}>
            <button onClick={onClose} className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-6 text-[15px] font-semibold backdrop-blur-xl" aria-label="Close scanner">
              <X size={18} /> Cancel
            </button>
          </div>
          <p className="absolute inset-x-0 text-center text-[11.5px] text-white/50" style={{ bottom: "calc(var(--safe-bottom) + 14px)" }}>
            Processed on your device. Nothing is uploaded.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

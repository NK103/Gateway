"use client";
import clsx from "clsx";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-[22px] bg-white shadow-card ring-1 ring-black/[0.04]", className)} {...p} />;
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx("flex items-end justify-between px-1", className)}>
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "plain";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold tracking-tight transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        size === "md" ? "h-11 px-5 text-[15px]" : "h-8 px-3.5 text-[13px]",
        variant === "primary" && "bg-ink text-white hover:bg-ink-2",
        variant === "secondary" && "bg-fill text-ink hover:bg-[#e7e7ea]",
        variant === "ghost" && "text-accent hover:bg-accent-soft",
        variant === "plain" && "text-ink hover:bg-fill",
        className,
      )}
      {...p}
    />
  );
}

export function IconButton({ className, label, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={clsx("grid size-10 place-items-center rounded-full bg-white/90 text-ink shadow-pill ring-1 ring-black/5 backdrop-blur-xl transition hover:bg-white active:scale-95", className)}
      {...p}
    />
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={clsx("flex rounded-xl bg-fill p-0.5", className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex-1 rounded-[10px] font-medium tracking-tight transition",
            size === "md" ? "h-8 px-2.5 text-[13px]" : "h-7 px-2 text-[12px]",
            value === o.value ? "bg-white text-ink shadow-sm ring-1 ring-black/5" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} />;
}

export function Divider({ className }: { className?: string }) {
  return <div className={clsx("h-px bg-hairline", className)} />;
}

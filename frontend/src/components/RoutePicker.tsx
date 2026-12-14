"use client";

import { ROUTES } from "@/lib/game";
import { RouteIcon } from "./RouteIcon";

/** Local-only selection. Nothing here leaves the browser until the player locks in (encrypted). */
export function RoutePicker({
  value,
  onChange,
  accent,
  disabled,
  label,
}: {
  value: number | null;
  onChange: (v: number) => void;
  accent: "thief" | "gold";
  disabled?: boolean;
  label: string;
}) {
  const on = accent === "thief" ? "border-thief bg-thief/10 text-thief" : "border-gold bg-gold/10 text-gold";
  return (
    <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-3">
      <legend className="sr-only">{label}</legend>
      {ROUTES.map((r) => {
        const selected = value === r.id;
        return (
          <label
            key={r.id}
            className={`cursor-pointer rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-snow/40 ${
              selected ? on : "border-line bg-ink-800 text-mist hover:border-mist/50"
            } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
          >
            <input
              type="radio"
              name="route"
              className="sr-only"
              checked={selected}
              onChange={() => onChange(r.id)}
            />
            <RouteIcon id={r.id} />
            <div className="mt-3 font-semibold text-snow">{r.name}</div>
            <p className="mt-1 text-sm text-mist">{r.blurb}</p>
          </label>
        );
      })}
    </fieldset>
  );
}

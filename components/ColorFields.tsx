"use client";

import { COLOR_FAMILIES, guessColorFamily } from "@/lib/families";

type Props = {
  shade: string;
  onShadeChange: (v: string) => void;
  family: string;
  onFamilyChange: (v: string) => void;
  family2: string;
  onFamily2Change: (v: string) => void;
  inputClass: string;
};

/**
 * Color Family (main body color, used for "which colors sell"), an optional
 * Second Color (border/pallu, for color combinations), and the free-typed
 * shade name. Typing a shade suggests a family until one is picked by hand.
 */
export function ColorFields({
  shade,
  onShadeChange,
  family,
  onFamilyChange,
  family2,
  onFamily2Change,
  inputClass,
}: Props) {
  const labelClass = "text-sm font-medium text-sage-dark/80";
  return (
    <>
      <div className="flex gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <label className={labelClass}>Color Family</label>
          <select value={family} onChange={(e) => onFamilyChange(e.target.value)} className={inputClass}>
            <option value="">Pick...</option>
            {COLOR_FAMILIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label className={labelClass}>Second Color</label>
          <select value={family2} onChange={(e) => onFamily2Change(e.target.value)} className={inputClass}>
            <option value="">None</option>
            {COLOR_FAMILIES.filter((f) => f !== family && f !== "Multi").map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="-mt-2 text-xs text-sage-dark/50">
        Main body color, plus the border/pallu color if different. Use Multi only when no single color
        stands out.
      </p>

      <div className="flex flex-col gap-1">
        <label className={labelClass}>Shade</label>
        <input
          value={shade}
          onChange={(e) => {
            onShadeChange(e.target.value);
            // Suggest a family from the typed shade, unless one was picked by hand.
            const guess = guessColorFamily(e.target.value);
            if (guess && (!family || family === guessColorFamily(shade))) onFamilyChange(guess);
          }}
          placeholder="e.g. Peacock Blue"
          className={inputClass}
        />
      </div>
    </>
  );
}

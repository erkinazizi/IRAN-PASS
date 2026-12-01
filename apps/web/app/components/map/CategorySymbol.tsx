import { useId } from "react";

import type { Category } from "~/lib/categories";
import { CATEGORY_VISUALS, PATTERN_INK, PATTERN_SIZE } from "~/lib/category-visuals";

/** Definition of a category's map pattern, to be used inside <defs>. */
export function CategoryPattern({ id, category }: { id: string; category: Category }) {
  const { color, pattern, ink } = CATEGORY_VISUALS[category];
  return (
    <pattern id={id} width={PATTERN_SIZE} height={PATTERN_SIZE} patternUnits="userSpaceOnUse">
      <rect width={PATTERN_SIZE} height={PATTERN_SIZE} fill={color} />
      {pattern && <path d={pattern} stroke={PATTERN_INK[ink]} strokeWidth={1.5} fill="none" />}
    </pattern>
  );
}

/** Exactly how a category looks on the map. */
export function CategorySwatch({ category }: { category: Category }) {
  const id = useId();
  return (
    <svg aria-hidden width={24} height={16} className="shrink-0 rounded-sm ring-1 ring-slate-500">
      <defs>
        <CategoryPattern id={id} category={category} />
      </defs>
      <rect width={24} height={16} fill={`url(#${id})`} />
    </svg>
  );
}

/** The category's icon on its color. */
export function CategoryIcon({ category }: { category: Category }) {
  const { color, icon, ink } = CATEGORY_VISUALS[category];
  return (
    <svg
      aria-hidden
      viewBox="-4 -4 24 24"
      width={20}
      height={20}
      style={{ backgroundColor: color }}
      className={`shrink-0 rounded-full ring-1 ring-slate-500 ${ink === "dark" ? "text-slate-950" : "text-white"}`}
    >
      <path
        d={icon}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

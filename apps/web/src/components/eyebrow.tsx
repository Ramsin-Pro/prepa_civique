import type { ReactNode } from 'react';

/** Petit sur-titre en capitales au-dessus d'un titre. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-petit font-bold uppercase tracking-[0.08em] text-encre-doux">{children}</p>;
}

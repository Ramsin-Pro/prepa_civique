import type { ReactNode } from 'react';

/**
 * Questions-réponses repliables : on lit d'abord les questions, on ouvre celle qui nous concerne. Éléments natifs
 * <details> : ça marche sans JavaScript, au clavier et avec un lecteur d'écran.
 */
export function FaqAccordion({ items }: { items: { question: string; answer: ReactNode }[] }) {
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <details key={item.question} className="group rounded-carte border border-ligne bg-white px-5 open:shadow-carte">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
            {item.question}
            <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700 transition-transform group-open:rotate-45">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </summary>
          <div className="pb-5 text-encre-doux">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}

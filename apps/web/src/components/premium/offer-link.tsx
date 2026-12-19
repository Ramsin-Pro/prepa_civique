'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';

export type OfferPlace = 'quiz' | 'resultat-examen' | 'examen-blanc' | 'accueil';

/** Statistique interne (A08), sans cookie ni traceur : l'offre a été vue, ou cliquée, à cet endroit du site. */
function trackOffer(event: 'view' | 'click', place: OfferPlace, path?: string) {
  void fetch('/api/analytics/offer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, place, path }),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * Lien vers les tarifs qui compte l'offre vue et le clic, pour savoir quel endroit amène au Premium. L'offre est comptée
 * vue quand au moins la moitié du lien entre à l'écran, une seule fois par affichage de page : une offre en bas de page
 * jamais atteinte n'est pas comptée, et ni un nouveau rendu ni l'effet rejoué par React en développement (mode strict)
 * ne la comptent deux fois.
 */
export function OfferLink({ place, path, className, children }: { place: OfferPlace; path?: string; className?: string; children: ReactNode }) {
  const link = useRef<HTMLAnchorElement>(null);
  // Lieu déjà compté pour cet affichage (le ref survit au double effet du mode strict).
  const seen = useRef<string | null>(null);

  useEffect(() => {
    const key = `${place}|${path ?? ''}`;
    const element = link.current;
    if (seen.current === key || !element) return;
    const markSeen = () => {
      if (seen.current === key) return;
      seen.current = key;
      trackOffer('view', place, path);
    };
    // Navigateur très ancien sans IntersectionObserver : compté à l'affichage, comme avant.
    if (typeof IntersectionObserver === 'undefined') {
      markSeen();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
          markSeen();
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [place, path]);

  return (
    <Link ref={link} href="/tarifs#pass" className={className} onClick={() => trackOffer('click', place, path)}>
      {children}
    </Link>
  );
}

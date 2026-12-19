'use client';

import { useEffect, useRef, useState } from 'react';
import {
  SPEECH_RATES,
  browserVoices,
  formatRate,
  nextSpeechRate,
  pickBrowserVoice,
  setSpeechRate,
  speechStatus,
  speechStatusNow,
  useSpeechRate,
} from '@/lib/speech';

// Un seul extrait lu à la fois sur la page : lancer une lecture arrête la précédente.
let stopCurrent: (() => void) | null = null;

const pill =
  'inline-flex min-h-12 items-center gap-2 border border-ligne bg-white px-4 text-petit font-bold text-encre-doux transition-colors hover:border-sapin-500 hover:text-sapin-700';

/**
 * Lecture à voix haute (aide à la lecture, public A2-B1) avec la voix Rémy de Microsoft :
 * l'extrait vient du serveur (Azure Speech) quand `src` est fourni et que la voix est configurée,
 * sinon la voix du navigateur lit `text`. La vitesse se règle à côté (`rate`, par défaut), ou dans un réglage
 * commun à la page (`SpeechRateChoice`) ; elle s'applique même pendant la lecture.
 */
export function SpeakButton({ text, src, label = 'Écouter', rate: showRate = true }: { text: string; src?: string; label?: string; rate?: boolean }) {
  const rate = useSpeechRate();
  const [playing, setPlaying] = useState(false);
  const [supported, setSupported] = useState(false);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const spokenUpTo = useRef(0);
  const rateRef = useRef(rate);

  useEffect(() => {
    let cancelled = false;
    const canSpeak = 'speechSynthesis' in window;
    setSupported(canSpeak || Boolean(src));
    if (src) {
      void speechStatus().then((status) => {
        if (cancelled) return;
        if (status.available) {
          setSupported(true);
          setVoiceName('Rémy');
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Un nouveau texte (question suivante) arrête la lecture en cours.
  useEffect(() => stop, [text, src]);

  // Vitesse changée ici ou dans le réglage de la page : la lecture en cours suit, sans repartir du début.
  useEffect(() => {
    if (rateRef.current === rate) return;
    rateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    } else if (utteranceRef.current) {
      // La synthèse du navigateur ne change pas de vitesse en cours de phrase : on reprend au dernier mot lu.
      void speakWithBrowser(spokenUpTo.current);
    }
    // speakWithBrowser lit les références à jour : seule la vitesse déclenche cet effet.
  }, [rate]);

  function stop() {
    audioRef.current?.pause();
    audioRef.current = null;
    utteranceRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setPlaying(false);
    if (stopCurrent === stop) stopCurrent = null;
  }

  async function speakWithBrowser(from = 0) {
    if (!('speechSynthesis' in window)) {
      setPlaying(false);
      return;
    }
    const synth = window.speechSynthesis;
    const voice = pickBrowserVoice(await browserVoices());
    const utterance = new SpeechSynthesisUtterance(text.slice(from));
    utterance.lang = 'fr-FR';
    utterance.rate = rateRef.current;
    if (voice) {
      utterance.voice = voice;
      setVoiceName((current) => current ?? (/r[ée]my/i.test(voice.name) ? 'Rémy' : null));
    }
    spokenUpTo.current = from;
    // Position atteinte, pour reprendre au même mot si la vitesse change pendant la lecture.
    utterance.onboundary = (event) => {
      spokenUpTo.current = from + event.charIndex;
    };
    // Une lecture interrompue pour changer de vitesse ne doit pas arrêter celle qui la remplace.
    const finished = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setPlaying(false);
      }
    };
    utterance.onend = finished;
    utterance.onerror = finished;
    utteranceRef.current = utterance;
    synth.cancel();
    synth.speak(utterance);
  }

  async function play() {
    stopCurrent?.();
    stopCurrent = stop;
    setPlaying(true);

    // Hors ligne, l'extrait du serveur ne peut pas arriver : la voix du téléphone lit tout de suite, sans attente.
    const offline = navigator.onLine === false;
    const status = offline ? null : (speechStatusNow() ?? (src ? await speechStatus() : null));
    if (src && status?.available) {
      const audio = new Audio(src);
      audio.playbackRate = rateRef.current;
      audio.onended = () => setPlaying(false);
      // Extrait indisponible (quota, réseau…) : la voix du navigateur prend le relais.
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          void speakWithBrowser();
        }
      };
      audioRef.current = audio;
      try {
        await audio.play();
        return;
      } catch {
        if (audioRef.current !== audio) return;
        audioRef.current = null;
      }
    }
    await speakWithBrowser();
  }

  if (!supported) return null;

  return (
    <span className="inline-flex" title={voiceName ? `Voix ${voiceName} (Microsoft)` : undefined}>
      <button type="button" onClick={playing ? stop : play} aria-pressed={playing} className={`${pill} ${showRate ? 'rounded-l-full' : 'rounded-full'}`}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5L6 9H3v6h3l5 4V5z" />
          {playing ? <path d="M16 9l5 6M21 9l-5 6" /> : <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />}
        </svg>
        {playing ? 'Arrêter' : label}
      </button>
      {showRate && (
        <button
          type="button"
          onClick={() => setSpeechRate(nextSpeechRate(rate))}
          aria-label={`Vitesse de lecture : ${formatRate(rate)}. Changer la vitesse`}
          className={`${pill} -ml-px rounded-r-full px-3 tabular-nums`}
        >
          {formatRate(rate)}
        </button>
      )}
    </span>
  );
}

// Trois vitesses nommées suffisent : les plus rapides restent dans le bouton « 1× » des autres pages.
const RATE_CHOICES = [
  { value: SPEECH_RATES[0], label: 'Lente' },
  { value: SPEECH_RATES[1], label: 'Normale' },
  { value: SPEECH_RATES[2], label: 'Rapide' },
] as const;

/**
 * Réglage unique de la vitesse de lecture, pour tous les boutons « Écouter » de la page :
 * « Vitesse de lecture : Lente · Normale · Rapide ». Gardé sur l'appareil comme le bouton « 1× ».
 */
export function SpeechRateChoice({ className = '' }: { className?: string }) {
  const rate = useSpeechRate();
  // Une vitesse plus rapide choisie ailleurs (1,5× ou 2×) s'affiche comme « Rapide ».
  const current = rate > SPEECH_RATES[2] ? SPEECH_RATES[2] : rate;
  return (
    <div role="group" aria-label="Vitesse de lecture" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-petit ${className}`}>
      <span aria-hidden="true" className="text-encre-doux">
        Vitesse de lecture :
      </span>
      <span className="inline-flex">
        {RATE_CHOICES.map((choice, position) => {
          const checked = current === choice.value;
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={checked}
              onClick={() => setSpeechRate(choice.value)}
              className={`-ml-px inline-flex min-h-11 items-center border px-3 font-bold transition-colors first:ml-0 ${
                position === 0 ? 'rounded-l-full pl-4' : position === RATE_CHOICES.length - 1 ? 'rounded-r-full pr-4' : ''
              } ${checked ? 'relative z-10 border-sapin-700 bg-sapin-700 text-white' : 'border-ligne bg-white text-encre-doux hover:text-sapin-700'}`}
            >
              {choice.label}
            </button>
          );
        })}
      </span>
    </div>
  );
}

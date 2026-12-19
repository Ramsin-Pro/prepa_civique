/** `skipped` : question passée sans correction (refusée par le serveur, par exemple pendant un examen blanc en cours). */
export type Outcome = 'correct' | 'wrong' | 'skipped';

type Props = {
  total: number;
  /** Index de la question en cours (0 pour la première, total à la fin). */
  current: number;
  /** Résultat des questions déjà corrigées, dans l'ordre. */
  outcomes: readonly Outcome[];
};

/**
 * Barre de progression en forme de tracé : un jalon de 16 px par question. Une fois la question corrigée, le jalon
 * porte un symbole et pas seulement une couleur : ✓ réussie, ↻ à revoir (en ocre : une erreur est une étape), – passée.
 */
export function RouteProgress({ total, current, outcomes }: Props) {
  const span = Math.max(total - 1, 1);
  const position = (index: number) => `calc(8px + (100% - 16px) * ${index / span})`;
  const filled = Math.min(current, total - 1) / span;

  return (
    <div
      role="progressbar"
      aria-label="Progression"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={outcomes.length}
      aria-valuetext={`${outcomes.length} question${outcomes.length > 1 ? 's' : ''} sur ${total}`}
      className="relative h-4"
    >
      <span className="absolute inset-x-2 top-[7px] border-t-2 border-dotted border-trace" />
      <span
        className="absolute left-2 top-1.5 h-1 rounded-full bg-sapin-500 transition-[width] duration-200"
        style={{ width: `calc((100% - 16px) * ${filled})` }}
      />
      {Array.from({ length: total }, (_, index) => {
        const outcome = outcomes[index];
        const tone =
          outcome === 'correct'
            ? 'border-sapin-500 bg-sapin-500 text-white'
            : outcome === 'wrong'
              ? 'border-ocre-500 bg-ocre-100 text-ocre-700'
              : outcome === 'skipped'
                ? 'border-trace bg-papier text-encre-doux'
                : index === current
                  ? 'border-sapin-700 bg-white ring-2 ring-sapin-700/25'
                  : 'border-trace bg-white';
        return (
          <span
            key={index}
            className={`absolute top-0 grid size-4 -translate-x-1/2 place-items-center rounded-full border-2 ${tone}`}
            style={{ left: position(index) }}
          >
            {outcome === 'correct' && (
              <svg
                viewBox="0 0 12 12"
                className="size-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2.5 6.2l2.3 2.3L9.5 3.5" />
              </svg>
            )}
            {outcome === 'skipped' && (
              <svg
                viewBox="0 0 12 12"
                className="size-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M3 6h6" />
              </svg>
            )}
            {outcome === 'wrong' && (
              <svg
                viewBox="0 0 12 12"
                className="size-2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9.5 6a3.5 3.5 0 1 1-1.1-2.55" />
                <path d="M9.6 1.8v2.1H7.5" />
              </svg>
            )}
          </span>
        );
      })}
    </div>
  );
}

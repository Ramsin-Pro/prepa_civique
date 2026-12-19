/** Mode d'une série d'entraînement, tel que compté dans les statistiques internes (A08). */
export type SeriesMode = 'topic' | 'mixed' | 'review' | 'favorites' | 'errors' | 'sheet' | 'daily' | 'listen' | 'situations';

/**
 * Compteur interne d'une série : commencée, première réponse, terminée. Sans cookie ni identifiant durable :
 * le serveur ne garde qu'une empreinte qui change chaque jour. Un échec d'envoi ne gêne jamais l'entraînement.
 */
export function trackSeries(event: 'start' | 'first_answer' | 'finish', mode: SeriesMode, path?: string) {
  try {
    void fetch('/api/analytics/series', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event, mode, path }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Navigateur sans fetch ou hors ligne : rien à faire.
  }
}

const PARIS_DAY = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const PARIS_WEEKDAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short' });
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * « Ma semaine » (audit du 21/11/2026, R9) : les jours de la semaine en cours (lundi à dimanche, heure de Paris) où
 * la personne a répondu, et le nombre de questions travaillées. On ne garde que la dernière réponse par question :
 * c'est une estimation basse, suffisante pour encourager. Jamais de série de jours consécutifs.
 */
export function weekActivity(states: readonly { lastAnsweredAt: Date }[], now: Date) {
  const todayIndex = WEEKDAYS.indexOf(PARIS_WEEKDAY.format(now));
  const dayKeys = WEEKDAYS.map((_, index) => PARIS_DAY.format(new Date(now.getTime() - (todayIndex - index) * 24 * 60 * 60 * 1000)));
  const days = dayKeys.map(() => false);
  let answers = 0;
  for (const state of states) {
    const index = dayKeys.indexOf(PARIS_DAY.format(state.lastAnsweredAt));
    if (index === -1 || index > todayIndex) continue;
    days[index] = true;
    answers += 1;
  }
  return { days, today: todayIndex, answers };
}

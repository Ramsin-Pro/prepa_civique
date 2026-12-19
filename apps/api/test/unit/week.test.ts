import { describe, expect, it } from 'vitest';
import { weekActivity } from '../../src/questions/week.js';

describe('Ma semaine', () => {
  // Jeudi 19 novembre 2026, 15 h à Paris
  const now = new Date('2026-11-19T14:00:00Z');

  it('compte les jours de la semaine en cours, du lundi au jour même', () => {
    const states = [
      { lastAnsweredAt: new Date('2026-11-16T08:00:00Z') }, // lundi
      { lastAnsweredAt: new Date('2026-11-16T19:00:00Z') }, // lundi encore
      { lastAnsweredAt: new Date('2026-11-18T22:30:00Z') }, // mercredi 23 h 30 à Paris
      { lastAnsweredAt: new Date('2026-11-15T10:00:00Z') }, // dimanche de la semaine d'avant
    ];
    expect(weekActivity(states, now)).toEqual({ days: [true, false, true, false, false, false, false], today: 3, answers: 3 });
  });

  it('repart à zéro le lundi', () => {
    const monday = new Date('2026-11-23T06:00:00Z');
    expect(weekActivity([{ lastAnsweredAt: new Date('2026-11-22T20:00:00Z') }], monday)).toEqual({
      days: [false, false, false, false, false, false, false],
      today: 0,
      answers: 0,
    });
  });

  it('suit l’heure de Paris : 0 h 30 le mardi compte pour mardi', () => {
    const tuesday = new Date('2026-11-17T12:00:00Z');
    expect(weekActivity([{ lastAnsweredAt: new Date('2026-11-16T23:30:00Z') }], tuesday).days).toEqual([false, true, false, false, false, false, false]);
  });
});

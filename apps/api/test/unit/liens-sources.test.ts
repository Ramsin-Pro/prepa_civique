import { describe, expect, it } from 'vitest';
import { webUrl } from '../../src/routes/admin/editorial.js';
import { questionSchema } from '../../src/seed/content.js';

// Les adresses des sources s'affichent comme liens sur le site : http et https seulement (jamais « javascript: »
// ni « data: », exécutés au clic d'un candidat).

const question = (url: string) => ({
  reference: 'TST-AB-001',
  type: 'ORIGINAL_KNOWLEDGE',
  statement: 'Énoncé de test ?',
  answers: ['Bonne réponse', 'Autre 1', 'Autre 2', 'Autre 3'],
  explanation: 'Explication de test, assez longue pour être valide.',
  answerSource: { label: 'Source de test', url },
  confidence: 'high',
});

describe('adresses des sources', () => {
  it('accepte http et https, refuse les autres protocoles (back-office)', () => {
    expect(webUrl.safeParse('https://www.service-public.gouv.fr').success).toBe(true);
    expect(webUrl.safeParse('http://www.legifrance.gouv.fr').success).toBe(true);
    for (const url of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox', 'ftp://exemple.test']) {
      expect(webUrl.safeParse(url).success).toBe(false);
    }
  });

  it('refuse « javascript: » dans un fichier de contenu ou un import', () => {
    expect(questionSchema.safeParse(question('https://www.service-public.gouv.fr')).success).toBe(true);
    expect(questionSchema.safeParse(question('javascript:alert(1)')).success).toBe(false);
    expect(questionSchema.safeParse(question('data:text/html,x')).success).toBe(false);
  });
});

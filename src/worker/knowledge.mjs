// The evidence cards, read straight from the knowledge folder of this repository. What the
// site shows and what the repository holds are the same files.

import testTeachTest from '../../knowledge/evidence/test-teach-test-and-diagnostic-teaching.json' with { type: 'json' };
import testing from '../../knowledge/evidence/testing-as-learning.json' with { type: 'json' };
import practice from '../../knowledge/evidence/practice-design.json' with { type: 'json' };
import feedback from '../../knowledge/evidence/feedback-and-tutoring.json' with { type: 'json' };
import byTeaching from '../../knowledge/evidence/learning-by-teaching-and-video.json' with { type: 'json' };
import language from '../../knowledge/evidence/language-teaching.json' with { type: 'json' };
import experiments from '../../knowledge/evidence/kitchen-table-experiments.json' with { type: 'json' };
import taxonomies from '../../knowledge/evidence/taxonomies-of-success.json' with { type: 'json' };
import borrowed from '../../knowledge/evidence/cross-pollination.json' with { type: 'json' };
import apps from '../../knowledge/evidence/app-efficacy-and-standards.json' with { type: 'json' };
import measuring from '../../knowledge/evidence/measuring-change-and-harm.json' with { type: 'json' };
import fairness from '../../knowledge/evidence/fair-tests-and-fair-trials.json' with { type: 'json' };

export const STRANDS = [testTeachTest, testing, practice, feedback, byTeaching, language, experiments, taxonomies, borrowed, apps, measuring, fairness];

export const STRENGTHS = {
  strong: 'Several meta-analyses or large trials agree.',
  moderate: 'One meta-analysis or several controlled studies, with caveats.',
  emerging: 'A few studies.',
  contested: 'Credible evidence conflicts, or replications have failed.',
  theoretical: 'A framework, a method or a standard. Not a measured effect.',
};

export const CREDIT = 'Kitchen Table Pedagogy, CC BY 4.0. Quotations belong to their sources.';

export const CARDS = new Map();
for (const strand of STRANDS) for (const card of strand.cards) CARDS.set(card.id, { ...card, strand: strand.strand, strand_title: strand.title });

export const CARD_COUNT = CARDS.size;
export const SOURCE_COUNT = [...CARDS.values()].reduce((sum, card) => sum + card.sources.length, 0);

const brief = (card) => ({ id: card.id, title: card.title, evidence_strength: card.evidence_strength, claim: card.claim, mechanisms: card.mechanisms, origin_discipline: card.origin_discipline });

// Every strand with its cards in brief. `q` keeps the cards that mention every word given.
export function catalogue(q = '') {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const matches = (card) => {
    const text = [card.title, card.claim, card.plain_english, card.origin_discipline, ...card.mechanisms, ...(card.applies_to ?? [])].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  };
  return STRANDS.map((strand) => ({ strand: strand.strand, title: strand.title, cards: strand.cards.filter(matches).map(brief) })).filter((strand) => strand.cards.length > 0);
}

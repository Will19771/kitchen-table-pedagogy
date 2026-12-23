// Two whole conversations with the builder, as a person might type them. Both lessons are
// made up. The page can play them, and the tests use them to show that the script ends in a
// plan the checker accepts. The first has two tests. The second is a skill that no screen
// can test, so it has a debrief in place of each test.

const BOTTOM = 'Treats the bottom number like the top number';
const BOTH = 'Changes the top and the bottom together';

const question = (prompt, right, bottom, both, other) => [prompt, `* ${right}`, `${bottom} >> ${BOTTOM}`, `${both} >> ${BOTH}`, other].join('\n');

export const EXAMPLE = [
  'Halving and doubling a recipe',
  'Yes, with questions on a screen',
  'Children under 13',
  'At home',
  '12',
  'A phone',
  'English',
  'Doubles a fraction correctly\nHalves a fraction correctly',
  `${BOTTOM}\n${BOTH}`,
  `Doubles a fraction correctly\nHalves a fraction correctly\n${BOTTOM}`,
  'Keep it',
  'A changed version of an earlier lesson',
  '1',
  'I changed the pictures of pizza slices to real measuring cups because I expect learners to see that half of a quarter cup is a smaller cup.',

  // The first test: two questions on doubling, then two on halving.
  question('A recipe needs 1/3 cup of oil. You are making double. How much oil do you need?', '2/3 cup', '1/6 cup', '2/6 cup', '1/3 cup'),
  question('A recipe needs 1/4 teaspoon of salt. You are making double. How much salt do you need?', '1/2 teaspoon', '1/8 teaspoon', '2/8 teaspoon', '1/4 teaspoon'),
  'That is enough for this skill',
  question('A recipe needs 1/2 cup of sugar. You are making half. How much sugar do you need?', '1/4 cup', '1 cup', '2/4 cup', '1/2 cup'),
  question('A recipe needs 3/4 cup of flour. You are making half. How much flour do you need?', '3/8 cup', '3/2 cups', '6/8 cup', '1/4 cup'),
  'That is enough for this skill',

  // The second test: different questions on the same two skills.
  question('A recipe needs 1/5 cup of honey. You are making double. How much honey do you need?', '2/5 cup', '1/10 cup', '2/10 cup', '1/5 cup'),
  question('A recipe needs 1/6 cup of lemon juice. You are making double. How much lemon juice do you need?', '1/3 cup', '1/12 cup', '2/12 cup', '1/6 cup'),
  question('A recipe needs 1/4 cup of rice. You are making half. How much rice do you need?', '1/8 cup', '1/2 cup', '2/8 cup', '1/4 cup'),
  question('A recipe needs 3/10 of a bag of oats. You are making half. How much do you need?', '3/20 of a bag', '3/5 of a bag', '6/20 of a bag', '2/10 of a bag'),

  'Worked example with real measuring cups, 15\nSay why the bottom number grows when the amount is halved, 5',
  'After 7 days',
  'Yes, with credit to me (CC BY 4.0)',
  'A made-up example',
];

const SLIP = 'Says how to make a slip knot';
const LOOSE = 'Says the stitches must be loose enough to slide';
const YARN = 'Tells the working yarn from the tail';
const DROPPED = 'Says how to pick up a dropped stitch';
const TIGHT = 'Says to pull each stitch as tight as it will go';

// A prompt, and under it what an answer could show.
const prompt = (words, ...shows) => [words, ...shows].join('\n');

export const DEBRIEF_EXAMPLE = [
  'Casting on: twenty minutes with the needles',
  'No, it is done by hand or aloud',
  'Adults',
  'In a community group',
  '8',
  'A phone',
  'English',
  [SLIP, LOOSE, YARN, DROPPED].join('\n'),
  TIGHT,
  `${LOOSE}\n${TIGHT}`,
  'Keep it',
  'A new lesson',

  // The prompts: what every learner is asked, before the teaching and again after it.
  prompt('Tell me how you would get the first stitch onto the needle.', SLIP),
  prompt('Talk me through casting on ten stitches.', SLIP, LOOSE, YARN, TIGHT),
  prompt('How can you tell that a stitch is the right tightness?', LOOSE, TIGHT),
  prompt('Two strands hang from the needle. Which one do you knit with, and how can you tell?', YARN),
  prompt('The needle will not go into the next stitch. What has happened, and what would you do?', LOOSE, TIGHT),
  prompt('A stitch has slipped off the needle. What would you do?', DROPPED),
  'That is all my prompts',

  'Worked example with thick yarn and large needles, 10',
  'After 7 days',
  'Yes, with credit to me (CC BY 4.0)',
  'A made-up example',
];

// A whole conversation with the builder, as a person might type it. The lesson is made up.
// The page can play it, and the tests use it to show that the script ends in a plan the
// checker accepts.

const BOTTOM = 'Treats the bottom number like the top number';
const BOTH = 'Changes the top and the bottom together';

const question = (prompt, right, bottom, both, other) => [prompt, `* ${right}`, `${bottom} >> ${BOTTOM}`, `${both} >> ${BOTH}`, other].join('\n');

export const EXAMPLE = [
  'Halving and doubling a recipe',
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

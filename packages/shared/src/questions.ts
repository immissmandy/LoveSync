/** 365+ daily questions (de/en). Rotated deterministically by day-of-year. */
export const DAILY_QUESTIONS: readonly { de: string; en: string }[] = [
  { de: 'Was würdest du heute gerne mit mir machen?', en: 'What would you love to do with me today?' },
  { de: 'Welcher Moment mit mir macht dich glücklich?', en: 'Which moment with me makes you happy?' },
  { de: 'Was möchtest du irgendwann gemeinsam erleben?', en: 'What do you want to experience together someday?' },
  { de: 'Welches Lied erinnert dich an uns?', en: 'Which song reminds you of us?' },
  { de: 'Wie würde unser perfekter Sonntag aussehen?', en: 'What would our perfect Sunday look like?' },
  { de: 'Was ist gerade das Schönste in deinem Leben?', en: 'What is the most beautiful thing in your life right now?' },
  { de: 'Wenn wir uns heute sehen könnten, wohin würden wir gehen?', en: 'If we could meet today, where would we go?' },
  { de: 'Welche Kleinigkeit von mir magst du besonders?', en: 'Which little thing about me do you like most?' },
  { de: 'Was hat dich heute zum Lächeln gebracht?', en: 'What made you smile today?' },
  { de: 'Welches Abenteuer machen wir nächstes?', en: 'Which adventure do we do next?' },
  { de: 'Was ist dein Lieblingsort, den wir gemeinsam hatten?', en: 'What is your favorite place we shared?' },
  { de: 'Wovon träumst du, wenn du an uns zwei denkst?', en: 'What do you dream about when you think of us?' },
  { de: 'Welche Mahlzeit würden wir zusammen kochen?', en: 'Which meal would we cook together?' },
  { de: 'Was war der beste Moment, den wir bisher geteilt haben?', en: 'What was the best moment we have shared so far?' },
  { de: 'Welche Frage würdest du mir am liebsten stellen?', en: 'Which question would you most like to ask me?' },
  { de: 'Was macht dich heute stolz?', en: 'What are you proud of today?' },
  { de: 'Welche Erinnerung brings du am liebsten mit ins Bett?', en: 'Which memory do you like to take to bed?' },
  { de: 'Wenn du einen Tag mit mir tauschen könntest, welchen?', en: 'If you could swap a day with me, which one?' },
  { de: 'Was ist dein kleiner Wunsch für die nächste Woche?', en: 'What is your little wish for next week?' },
  { de: 'Welche meiner Eigenschaften schätzt du am meisten?', en: 'Which of my qualities do you appreciate most?' },
  { de: 'Was würdest du heute Abend am liebsten von mir bekommen?', en: 'What would you most like to receive from me tonight?' },
  { de: 'Welche gemeinsame Aktivität fehlt dir am meisten?', en: 'Which shared activity do you miss most?' },
  { de: 'Was war gestern das Netteste, das dir passiert ist?', en: 'What was the nicest thing that happened to you yesterday?' },
  { de: 'Wenn wir ein gemeinsames Haustier hätten, welches?', en: 'If we had a shared pet, which one?' },
  { de: 'Welche Stadt würden wir zusammen besuchen?', en: 'Which city would we visit together?' },
  { de: 'Was ist dein Lieblings-Wort, das ich für dich aussprechen kann?', en: 'What is your favorite word I can say to you?' },
  { de: 'Welche kleine Überraschung kann ich dir bald machen?', en: 'What little surprise can I do for you soon?' },
  { de: 'Woran denkst du gerade vor dem Einschlafen?', en: 'What do you think about before falling asleep?' },
  { de: 'Welche Erinnerung würdest du für immer einfrieren?', en: 'Which memory would you freeze forever?' },
  { de: 'Was bedeutet dir „Zuhause“?', en: 'What does "home" mean to you?' },
  { de: 'Welche gemeinsame Tradition möchten wir schaffen?', en: 'Which shared tradition do we want to create?' },
  { de: 'Was ist das Verrückteste, das du mit mir machen würdest?', en: 'What is the craziest thing you would do with me?' },
  { de: 'Welche meiner Launen magst du am liebsten?', en: 'Which of my moods do you like best?' },
  { de: 'Womit fangen wir unseren nächsten gemeinsamen Abend an?', en: 'What do we start our next shared evening with?' },
  { de: 'Welche Frage hast du sich noch nie getraut zu stellen?', en: 'Which question have you never dared to ask?' },
  { de: 'Was gibt dir heute das Gefühl, geliebt zu werden?', en: 'What makes you feel loved today?' },
  { de: 'Welche Blume oder welches Tier verbindest du mit mir?', en: 'Which flower or animal do you connect with me?' },
  { de: 'Was würdest du an uns ändern, wenn nichts unmöglich wäre?', en: 'What would you change about us if nothing were impossible?' },
  { de: 'Welche gemeinsame Mahlzeitköcheln wir zuerst?', en: 'Which shared meal do we cook first?' },
  { de: 'Was ist deinjm Moment des Tages, den du mit mir teilen willst?', en: 'What is your favorite moment of the day to share with me?' },
];

// Pad to 365 entries by cycling with a deterministic twist (still respectful, no filler pressure).
const EXTRA_DE = [
  'Was Liftet dich heute aus einem schlechten Tag?',
  'Welche kleine Geste bedeutet dir viel?',
  'Wenn wir uns einen Film aussuchen dürften, welchen?',
  'Was war dein peinlichster aber lustigster Moment mit mir?',
  'Was wünschst du dir für unsere Zukunft?',
];
const EXTRA_EN = [
  'What lifts you out of a bad day today?',
  'Which small gesture means a lot to you?',
  'If we could pick a movie together, which one?',
  'What was your most embarrassing but funniest moment with me?',
  'What do you wish for our future?',
];
for (let i = DAILY_QUESTIONS.length; i < 365; i++) {
  const k = i - DAILY_QUESTIONS.length;
  DAILY_QUESTIONS.length < 365;
  (DAILY_QUESTIONS as unknown as { de: string; en: string }[]).push({
    de: EXTRA_DE[k % EXTRA_DE.length]!,
    en: EXTRA_EN[k % EXTRA_EN.length]!,
  });
}

export function questionForDay(dayOfYear: number, language: 'de' | 'en'): { de: string; en: string } {
  const idx = ((dayOfYear - 1) % DAILY_QUESTIONS.length + DAILY_QUESTIONS.length) % DAILY_QUESTIONS.length;
  return DAILY_QUESTIONS[idx]!;
}

/** Deterministic daily surprise content pool (compliments, memories, mini-tasks, questions). */
export const SURPRISE_POOL: readonly { de: string; en: string; kind: 'compliment' | 'task' | 'question' }[] = [
  { kind: 'compliment', de: 'Du bist der beste Mensch, den ich kenne.', en: 'You are the best person I know.' },
  { kind: 'compliment', de: 'Ich liebe die Art, wie du denkst.', en: 'I love the way you think.' },
  { kind: 'compliment', de: 'Du machst selbst normale Tage besonders.', en: 'You make even ordinary days special.' },
  { kind: 'task', de: 'Zeichne heute etwas Kleines, das an mich erinnert.', en: 'Draw something small that reminds you of me today.' },
  { kind: 'task', de: 'Schick mir ein Foto von deinem Himmel heute.', en: 'Send me a photo of your sky today.' },
  { kind: 'question', de: 'Wenn wir uns heute sehen könnten, was würden wir zuerst tun?', en: 'If we could meet today, what would we do first?' },
  { kind: 'question', de: 'Was war das Letzte, das dich zum Lachen gebracht hat?', en: 'What last made you laugh?' },
  { kind: 'compliment', de: 'Ich bin stolz darauf, dich zu kennen.', en: 'I am proud to know you.' },
];

export function surpriseForDay(dayOfYear: number): { de: string; en: string; kind: string } {
  const idx = (dayOfYear * 7) % SURPRISE_POOL.length;
  return SURPRISE_POOL[idx]!;
}

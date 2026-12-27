import data from './catalog.json' with { type: 'json' };
import senses from './senses.json' with { type: 'json' };
import { grammar } from './grammar.js';
import { stories } from './stories.js';

export const { catalog, levels } = data;
export { senses };

export function dictionaryEntries(code) {
  return senses.flatMap(sense => (sense.terms[code] || []).map(term => [term, sense.gloss, sense]));
}

// A passage can support several different assignments. Give it one place on the reading shelf.
function readings(units) {
  const seen = new Set();
  const shelf = [];
  for (const [index, unit] of units.entries()) {
    for (const lesson of unit.lessons) {
      const lines = lesson.sections?.filter(s => s.passage).flatMap(s => s.examples) || [];
      const fresh = lines.filter(([text]) => !seen.has(text));
      if (!fresh.length) continue;
      fresh.forEach(([text]) => seen.add(text));
      shelf.push({
        id: lesson.id, title: lesson.name, subtitle: lesson.summary, unit: index + 1, level: unit.level,
        character: shelf.length % 2 ? 'roux' : 'pip', passage: true, practice: lesson.practice,
        lines: lines.map(([text, translation, reading]) => ({ text, translation, reading })),
      });
    }
  }
  return shelf;
}

export async function populateCourse(code, course) {
  const { default: pack } = await import(`./library/${code}.json`, { with: { type: 'json' } });
  if (course.trainer) return;
  const entries = dictionaryEntries(code);
  const units = pack.units.map(unit => ({
    ...unit,
    description: unit.lessons[0].summary,
    lessons: unit.lessons.map(lesson => ({
      ...lesson, level: unit.level, icon: lesson.sections.some(s => s.passage) ? 'book-open' : 'grammar',
      phrases: lesson.sections.flatMap(s => s.examples),
    })),
  }));
  const lessons = units.flatMap(unit => unit.lessons);
  const examples = lessons.flatMap(lesson => lesson.phrases);
  for (const lesson of lessons) {
    lesson.pool = examples;
    lesson.words = entries;
    lesson.segments = pack.segments;
  }
  const [word, gloss, sense] = entries.find(([, gloss]) => gloss === 'book') || entries[0];
  course.word ??= [word, '', gloss + ' · ' + sense.definition];
  course.units = [...(course.units || []), ...units];
  course.trainer = pack.trainer;
  stories[code] = [...(stories[code] || []), ...readings(course.units)];
  grammar[code] = [...(grammar[code] || []), ...pack.study.map(guide => {
    const { check, level } = lessons.find(l => l.id === guide.lesson);
    return {
      ...guide, topic: guide.summary, level,
      checks: [[check.prompt, check.choices, check.answer, check.explanation]],
    };
  })];
}

function choice(type, pair, pool, reverse = false) {
  const [source, target] = reverse ? [1, 0] : [0, 1];
  const answer = pair[target];
  const options = new Set([answer]);
  for (const other of pool) {
    if (other[source] !== pair[source]) options.add(other[target]);
    if (options.size === 4) break;
  }
  return { type, phrase: pair[0], prompt: pair[source], answer, options: [...options] };
}

function tokens(text, segments) {
  if (segments && Object.hasOwn(segments, text)) return segments[text];
  return [...text.matchAll(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu)]
    .map(match => [match.index, match[0]]);
}

function gap([text, hint], pool, offset, segments) {
  const words = tokens(text, segments);
  const [index, answer] = words[offset % words.length];
  const options = new Set([answer]);
  for (const [phrase] of pool) {
    for (const [, word] of tokens(phrase, segments)) {
      if (word.toLowerCase() !== answer.toLowerCase()) options.add(word);
      if (options.size === 4) break;
    }
    if (options.size === 4) break;
  }
  const prompt = text.slice(0, index) + '___' + text.slice(index + answer.length);
  return { type: 'cloze', prompt, answer, hint, options: [...options] };
}

export function pathQuestions(lesson, review) {
  const { phrases, check, words, segments } = lesson;
  const offset = review ? 1 : 0;
  const first = phrases[offset % phrases.length];
  const second = phrases[(offset + 1) % phrases.length];
  const distance = pair => Math.abs(pair[1].length - first[1].length);
  const pool = [...phrases, ...lesson.pool.slice().sort((a, b) => distance(a) - distance(b)), ...words];
  const passage = phrases.length === 1;
  // Vary the missing words across assignments which share a reading.
  const seed = Array.from(lesson.id).reduce((sum, char) => sum + char.codePointAt(0), offset);
  const third = phrases[(offset + 2) % phrases.length];
  const count = tokens(third[0], segments).length;
  return [
    choice('listen', first, pool),
    passage && count > 1 ? gap(first, pool, seed + 1, segments) : choice('reverse', second, pool, true),
    count > 1 ? gap(third, pool, seed, segments) : choice('choice', third, pool),
    { type: 'check', prompt: check.prompt, answer: check.choices[check.answer], options: check.choices, explanation: check.explanation },
  ].map(question => ({ ...question, exact: true }));
}

export function verbPrompts(trainer, form = '', verb = '') {
  return trainer.verbs.filter(v => !verb || v.infinitive === verb).flatMap(({ infinitive, conjugations }) =>
    Object.entries(conjugations).filter(([key]) => !form || form === key).flatMap(([key, subjects]) =>
      Object.entries(subjects).map(([subject, value]) => ({
        infinitive, language: trainer.language, subject: trainer.subjectLabels[subject], form: trainer.formLabels[key],
        answers: [value].flat(),
      }))));
}

export function matchesVerb(prompt, input) {
  const clean = text => text.normalize('NFC').trim().toLocaleLowerCase(prompt.language).replaceAll("'", '’').replace(/\s+/g, ' ');
  return prompt.answers.some(answer => clean(answer) === clean(input));
}

// Run from the repo root with a trusted LangCentral checkout. See docs/development.md for provenance.
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] || '../langcentral');
const source = (file) => import(pathToFileURL(resolve(root, 'content', file + '.mjs')));
const { courses } = await source('courses');
const { guides } = await source('guides');
const { verbCourses } = await source('verb-courses');
const { makeSenses } = await source('dictionary-senses');
const { levels } = await source('courses/levels');
const codes = Object.fromEntries(courses.map(c => [c.id, c.id === 'african-french' ? 'fr-x-africa' : c.language]));
if (new Set(Object.values(codes)).size !== courses.length) throw Error('Course code collision');

const write = (file, data) => writeFile('src/' + file + '.json', JSON.stringify(data, null, 2) + '\n');
const catalog = {};
await mkdir('src/library', { recursive: true });
await mkdir('public/flags', { recursive: true });
const flagFile = name => copyFile(resolve(root, 'site/assets/flags', name), 'public/flags/' + name);
await flagFile('LICENSE.txt');
for (const course of courses) {
  const { id, name, native, language } = course;
  const code = codes[id];
  const flag = course.flag && course.flag !== 'de-by' ? course.flag : null;
  if (flag) await flagFile(flag + '.svg');
  catalog[code] = { name, native, locale: language, flag };
  const lessons = course.lessons.map(({ id, title, summary, sections, check, practice }) =>
    ({ id: 'path-' + id, name: title, summary, sections, check, practice }));
  const units = course.units.map(([title, start, level = 'A1'], index) => {
    const from = course.lessons.findIndex(l => l.id === start);
    const next = course.units[index + 1];
    const to = next ? course.lessons.findIndex(l => l.id === next[1]) : lessons.length;
    if (from < 0 || from >= to) throw Error('Bad unit in ' + id);
    return { title, level, lessons: lessons.slice(from, to) };
  });
  const study = guides.filter(g => g.course === id).map(({ id, title, summary, minutes, lesson, sections }) =>
    ({ id: 'guide-' + id, title, summary, minutes, lesson: 'path-' + lesson, sections }));
  // Fix boundaries at import time so scoring doesn't depend on a device's ICU version.
  let segments;
  if (['ja', 'zh-Hans'].includes(code)) {
    const tokenizer = new Intl.Segmenter(code, { granularity: 'word' });
    const texts = lessons.flatMap(l => l.sections.flatMap(s => s.examples.map(([text]) => text)));
    segments = Object.fromEntries([...new Set(texts)].map(text => [
      text, [...tokenizer.segment(text)].filter(t => t.isWordLike).map(t => [t.index, t.segment]),
    ]));
  }
  await write('library/' + code, { units, study, trainer: verbCourses[id], segments });
}
const senses = makeSenses(courses).map(({ terms, ...sense }) => ({
  ...sense, terms: Object.fromEntries(Object.entries(terms).map(([id, forms]) => [codes[id] || 'en', forms])),
}));
await write('catalog', { catalog, levels });
await write('senses', senses);

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { courses, getLessons, loadCourse, makeQuestions } from '../src/courses.js';
import { dictionaryEntries, levels, verbPrompts, matchesVerb } from '../src/library.js';
import { stories } from '../src/stories.js';
import { grammar } from '../src/grammar.js';
import { awardAttempt, validateAttempt, validateBookmark, validateGrammar, validateReading, readSettings } from '../src/progress-rules.js';
import { requestLocal } from '../src/local-progress.js';

function unique(items) {
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
}

test('every course has a playable path in each level, with the same scoring in review', async () => {
  assert.equal(Object.keys(courses).length, 48);
  for (const code of Object.keys(courses)) {
    const [course] = await Promise.all([loadCourse(code), loadCourse(code)]);
    const lessons = getLessons(course);
    unique(lessons);
    assert.ok(lessons.length >= 30);
    assert.deepEqual([...new Set(lessons.map(l => l.level))], levels.map(([key]) => key));
    let previous;
    for (const lesson of lessons) {
      for (const mode of ['lesson', 'review']) {
        const questions = makeQuestions(lesson, mode === 'review');
        assert.equal(questions.length, 4);
        for (const question of questions) {
          assert.ok(question.prompt && question.answer.trim());
          if (question.type === 'translate') continue;
          assert.ok(question.options.includes(question.answer));
          assert.equal(new Set(question.options).size, question.options.length);
          assert.ok(question.options.length >= 3 && question.options.length <= 4);
          if (question.type === 'cloze') assert.equal(question.prompt.split('___').length, 2);
        }
        const attempt = { course: code, lesson: lesson.id, mode, answers: questions.map(q => q.answer), attemptId: randomUUID(), questionSet: 2 };
        const result = validateAttempt(attempt);
        const prerequisite = previous?.level === lesson.level ? previous.id : undefined;
        assert.deepEqual(result, { score: 4, prerequisite });
        if (prerequisite) assert.throws(() => awardAttempt([], attempt, result), { status: 409 });
        assert.equal(awardAttempt(prerequisite ? [prerequisite] : [], attempt, result).xp, mode === 'lesson' ? 15 : 10);
        attempt.answers.fill('incorrect answer');
        assert.equal(validateAttempt(attempt).score, 0);
      }
      previous = lesson;
    }
  }
});

test('all readings, study guides, verb variants and dictionary terms work within their own course', async () => {
  for (const code of Object.keys(courses)) {
    const course = await loadCourse(code);
    unique(stories[code]);
    unique(grammar[code]);
    assert.ok(stories[code].length && grammar[code].length >= 4);
    for (const story of stories[code]) {
      assert.ok(story.lines.length);
      validateReading({ course: code, story: story.id });
    }
    for (const lesson of grammar[code]) {
      validateGrammar({ course: code, lesson: lesson.id, answers: lesson.checks.map(check => check[2]) });
    }
    const dictionary = dictionaryEntries(code);
    assert.ok(dictionary.length >= 40);
    for (const [word] of dictionary) validateBookmark(code, { word, saved: true });
    const prompts = verbPrompts(course.trainer);
    assert.ok(prompts.length);
    for (const prompt of prompts) {
      assert.ok(prompt.infinitive && prompt.form && prompt.subject !== undefined);
      assert.ok(!matchesVerb(prompt, ''));
      for (const answer of prompt.answers) assert.ok(matchesVerb(prompt, answer));
    }
  }
  const intro = getLessons(courses.ja)[0];
  const gap = makeQuestions(intro, false)[2];
  assert.equal(gap.prompt.replace('___', gap.answer), '私はミナです。');
  assert.ok(['私', 'は', 'ミナ', 'です'].includes(gap.answer));
  const forms = verbPrompts(courses.ja.trainer, 'present', '書く（かく）');
  assert.equal(forms.length, 1);
  assert.ok(matchesVerb(forms[0], 'かきます'));
  assert.ok(!matchesVerb(forms[0], 'かきました'));
  assert.throws(() => readSettings({ name: 'Ada', goal: 20, course: ['ja'] }), { status: 400 });
  assert.equal(await loadCourse('__proto__'), undefined);
});

test('parallel course loads are idempotent and saved advanced lessons survive switching', async () => {
  let data = null;
  const storage = { get: () => data, set: value => { data = value; } };
  const request = (route, body) => requestLocal(storage, 'UTC', route, body);
  const [course] = await Promise.all([loadCourse('ar'), loadCourse('ar')]);
  assert.equal(getLessons(course).length, 30);
  const settings = { name: 'Ada', course: 'ar', goal: 20 };
  await request('settings', settings);
  const lesson = getLessons(course).find(item => item.level === 'C2');
  const answers = makeQuestions(lesson, false).map(question => question.answer);
  const attempt = { course: 'ar', lesson: lesson.id, mode: 'lesson', attemptId: randomUUID(), answers, questionSet: 2 };
  assert.equal((await request('attempt', attempt)).result.xp, 15);
  await request('bookmark', { word: 'مرحبا', saved: true });
  await request('settings', { ...settings, course: 'es' });
  assert.deepEqual((await request('state')).completed, []);
  await request('settings', settings);
  const restored = await request('state');
  assert.deepEqual(restored.paths.ar, { last: lesson.id, completed: 1 });
  assert.deepEqual(restored.completed, [lesson.id]);
  assert.deepEqual(restored.bookmarks, ['مرحبا']);
  assert.equal(restored.totalXp, 15);
});

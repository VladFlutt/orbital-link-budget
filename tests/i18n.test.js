import test from 'node:test';
import assert from 'node:assert/strict';
import { copy, hints, languages } from '../src/i18n.js';
import { lessons, terms } from '../src/content.js';
test('UI, help, lessons and all glossary entries have three nonempty translations',()=>{
  const values=[...Object.values(copy),...Object.values(hints),...lessons.flatMap(l=>[l.title,l.body]),...terms.flatMap(t=>[t.name,t.body])];
  for(const value of values)for(const lang of languages)assert.ok(typeof value[lang]==='string'&&value[lang].length>0,`${lang} missing`);
  assert.ok(terms.length>=24);assert.equal(new Set(terms.map(t=>t.id)).size,terms.length);
});

/* V1.2.0 dedupe / count report (dev tool, NOT shipped to the runtime).
   Run: node tools/report_v12.js
   Prints library totals before/after V1.2.0, per-world counts for the new worlds,
   and every dedupe / sentence-quality check. Exits 1 if any check fails. */
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

global.window = {};
var files = fs.readdirSync(ROOT).filter(function (f) { return /^data.*\.js$/.test(f); }).sort();
files.forEach(function (f) { require(path.join(ROOT, f)); });
var WORLDS = global.window.WORLDS;
var inflectionOf = require('./check_candidates.js').inflectionOf;

var oldW = WORLDS.filter(function (w) { return w.group !== 'cartoon'; });
var newW = WORLDS.filter(function (w) { return w.group === 'cartoon'; });
function stats(list) {
  var n = 0, u = {};
  list.forEach(function (w) { w.words.forEach(function (e) { n++; u[e.word.toLowerCase()] = 1; }); });
  return { worlds: list.length, entries: n, unique: Object.keys(u).length, set: u };
}
var before = stats(oldW), added = stats(newW), after = stats(WORLDS);

var fails = 0;
function check(label, bad) {
  console.log((bad.length ? '  FAIL ' : '  ok   ') + label + (bad.length ? ' -> ' + bad.slice(0, 10).join(', ') : ''));
  if (bad.length) { fails++; }
}

console.log('Word Adventure V1.2.0 dedupe / count report\n');
console.log('Before V1.2.0 : ' + before.worlds + ' worlds, ' + before.entries + ' entries, ' + before.unique + ' unique words (case-insensitive)');
console.log('V1.2.0 added  : ' + added.worlds + ' worlds, ' + added.entries + ' entries, ' + added.unique + ' unique words');
console.log('After V1.2.0  : ' + after.worlds + ' worlds, ' + after.entries + ' entries, ' + after.unique + ' unique words\n');

console.log('New worlds:');
newW.forEach(function (w) { console.log('  ' + w.id + '  ' + w.key + '  ' + w.name_en + ' / ' + w.name_zh + '  (' + w.words.length + ')'); });
console.log('');

var crossDup = [], inBatchDup = [], seen = {}, inflOld = [], revOld = [];
newW.forEach(function (w) {
  w.words.forEach(function (e) {
    var k = e.word.toLowerCase();
    if (before.set[k]) { crossDup.push(e.word); }
    if (seen[k]) { inBatchDup.push(e.word); }
    seen[k] = 1;
    var b = inflectionOf(k, before.set);
    if (b) { inflOld.push(k + '<' + b); }
    if (before.set[k + 's'] || before.set[k + 'es'] || before.set[k + 'ing']) { revOld.push(k); }
  });
});
var allowRev = { ha: 1, nestle: 1, fence: 1, discus: 1, sometime: 1, pant: 1 };
revOld = revOld.filter(function (k) { return !allowRev[k]; });

var sentAll = {}, sentDup = [], emptyF = [], fieldsBad = [];
oldW.forEach(function (w) { w.words.forEach(function (e) { sentAll[e.sentence.toLowerCase()] = 1; }); });
newW.forEach(function (w) {
  w.words.forEach(function (e) {
    ['word', 'meaning', 'syllables', 'sentence', 'sentence_zh'].forEach(function (f) { if (!e[f]) { emptyF.push(e.word + '.' + f); } });
    if (!('emoji' in e)) { fieldsBad.push(e.word); }
    var s = e.sentence.toLowerCase();
    if (sentAll[s]) { sentDup.push(e.word); }
    sentAll[s] = 1;
  });
});

/* template detector: sentences that become identical once the headword is removed */
var skel = {}, tmpl = [];
newW.forEach(function (w) {
  w.words.forEach(function (e) {
    var k = e.word.toLowerCase();
    var sk = e.sentence.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/)
      .filter(function (t) { return t && t.indexOf(k.slice(0, Math.max(3, k.length - 2))) !== 0; }).join(' ');
    if (skel[sk]) { tmpl.push(e.word + '~' + skel[sk]); } else { skel[sk] = e.word; }
  });
});
/* opening-pattern spread: how many sentences share the same first three words */
var opens = {};
newW.forEach(function (w) { w.words.forEach(function (e) {
  var o = e.sentence.toLowerCase().split(/\s+/).slice(0, 3).join(' ');
  opens[o] = (opens[o] || 0) + 1;
}); });
var topOpen = Object.keys(opens).sort(function (a, b) { return opens[b] - opens[a]; }).slice(0, 5)
  .map(function (o) { return '"' + o + '" x' + opens[o]; });

console.log('Checks:');
check('no V1.2.0 word already in the pre-1.2.0 library (case-insensitive)', crossDup);
check('no word repeated inside V1.2.0', inBatchDup);
check('no V1.2.0 word is a regular -s/-ed/-ing form of a shipped word', inflOld);
check('no V1.2.0 word is the base of a shipped -s/-ing form', revOld);
check('all V1.2.0 fields present and non-empty (emoji key present)', emptyF.concat(fieldsBad));
check('every V1.2.0 sentence is unique across the whole library', sentDup);
check('no template-like sentence pairs (same sentence minus the headword)', tmpl);
console.log('\nMost common sentence openings (template smell check): ' + topOpen.join(', '));

var size = 0;
fs.readdirSync(ROOT).forEach(function (f) {
  if (/\.(js|html|css)$/.test(f)) { size += fs.statSync(path.join(ROOT, f)).size; }
});
console.log('Shipped package size (html/css/js at root): ' + (size / 1024 / 1024).toFixed(2) + ' MB (cap 10 MB)');
if (size > 9 * 1024 * 1024) { console.log('  FAIL size over 9 MB'); fails++; }

console.log('\n' + (fails ? fails + ' check(s) FAILED' : 'All report checks passed.'));
process.exit(fails ? 1 : 0);

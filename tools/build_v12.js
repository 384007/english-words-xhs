/* V1.2.0 world builder (dev tool, NOT shipped to the runtime).
   Source: tools/v12/*.txt, hand-written entries (one per line):
     @ key|name_en|name_zh|emoji          starts a new world
     word|meaning|syllables|sentence|sentence_zh[|emoji]
   An empty syllables field means the word is a single syllable (syllables = word).
   Emits data-v12-NN.js (ES5-safe UMD, same data contract as every other world).

   Hard checks (build fails on any):
     - word already in the shipped library (case-insensitive, excluding data-v12-*)
     - word repeated inside the V1.2.0 batch
     - missing / empty field
     - example sentence does not contain the word (or an inflected form of it)
     - example sentence identical to any other sentence in the library
     - two V1.2.0 sentences with the same skeleton once the headword is removed
       (catches "swap the word into a pattern" template sentences)
   Run: node tools/build_v12.js
*/
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var SRC = path.join(__dirname, 'v12');

global.window = {};
fs.readdirSync(ROOT).filter(function (f) { return /^data.*\.js$/.test(f) && !/^data-v12-/.test(f); }).sort()
  .forEach(function (f) { require(path.join(ROOT, f)); });
var EXIST = {}, SENT = {};
(global.window.WORLDS || []).forEach(function (w) {
  (w.words || []).forEach(function (e) {
    EXIST[String(e.word).toLowerCase()] = w.key;
    SENT[String(e.sentence).toLowerCase().trim()] = w.key + ':' + e.word;
  });
});

function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9' -]/g, ' ').replace(/\s+/g, ' ').trim(); }

/* does the sentence use the headword (allowing inflection and hyphen/space variants)? */
function usesWord(word, sentence) {
  var s = ' ' + norm(sentence).replace(/-/g, ' ') + ' ';
  var w = word.toLowerCase().replace(/-/g, ' ');
  var forms = [w];
  var stem = w.replace(/e$/, '');
  forms.push(w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing', stem + 'ing', w + 'er', w + 'est', w + 'ly', w + "'s");
  if (/y$/.test(w)) { var b = w.slice(0, -1); forms.push(b + 'ies', b + 'ied', b + 'ier', b + 'iest', b + 'ily'); }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(w)) { var d = w + w.slice(-1); forms.push(d + 'ed', d + 'ing', d + 'er', d + 'est'); }
  if (/f$/.test(w)) { forms.push(w.slice(0, -1) + 'ves'); }
  if (/fe$/.test(w)) { forms.push(w.slice(0, -2) + 'ves'); }
  if (/le$/.test(w)) { forms.push(w.slice(0, -1) + 'y'); }
  for (var i = 0; i < forms.length; i++) { if (s.indexOf(' ' + forms[i] + ' ') >= 0) { return true; } }
  return false;
}
function skeleton(word, sentence) {
  var w = word.toLowerCase().replace(/-/g, ' ');
  var s = norm(sentence).replace(/-/g, ' ');
  return s.split(' ').filter(function (t) { return t.indexOf(w.split(' ')[0].slice(0, Math.max(3, w.length - 2))) !== 0; }).join(' ');
}

var worlds = [], cur = null, errors = [], seen = {}, skel = {}, batchSent = {};
fs.readdirSync(SRC).filter(function (f) { return /\.txt$/.test(f); }).sort().forEach(function (f) {
  fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').forEach(function (raw, ln) {
    var line = raw.trim();
    var where = f + ':' + (ln + 1);
    if (!line || line.charAt(0) === '#') { return; }
    if (line.charAt(0) === '@') {
      var h = line.slice(1).trim().split('|');
      cur = { key: h[0].trim(), name_en: h[1].trim(), name_zh: h[2].trim(), emoji: (h[3] || '📺').trim(), words: [] };
      worlds.push(cur); return;
    }
    var p = line.split('|');
    if (p.length < 5) { errors.push(where + ' bad field count: ' + line); return; }
    var e = { word: p[0].trim(), meaning: p[1].trim(), syllables: p[2].trim() || p[0].trim(),
      sentence: p[3].trim(), sentence_zh: p[4].trim(), emoji: (p[5] || '').trim() };
    var lw = e.word.toLowerCase();
    if (!cur) { errors.push(where + ' entry before any @ world header'); return; }
    if (!e.word || !e.meaning || !e.sentence || !e.sentence_zh) { errors.push(where + ' empty field: ' + e.word); }
    if (EXIST[lw]) { errors.push(where + ' already in library (' + EXIST[lw] + '): ' + e.word); return; }
    if (seen[lw]) { errors.push(where + ' repeated in batch (' + seen[lw] + '): ' + e.word); return; }
    seen[lw] = where;
    if (!usesWord(e.word, e.sentence)) { errors.push(where + ' sentence does not use word "' + e.word + '": ' + e.sentence); }
    var ns = e.sentence.toLowerCase().trim();
    if (SENT[ns]) { errors.push(where + ' sentence copied from ' + SENT[ns]); }
    if (batchSent[ns]) { errors.push(where + ' sentence repeated from ' + batchSent[ns]); }
    batchSent[ns] = where;
    var sk = skeleton(e.word, e.sentence);
    if (skel[sk]) { errors.push(where + ' template-like: same skeleton as ' + skel[sk] + ' -> "' + sk + '"'); }
    skel[sk] = where + ' (' + e.word + ')';
    cur.words.push(e);
  });
});

/* regular-inflection padding check: no new word may just be -s/-ed/-ing of a word
   already in the library or elsewhere in this batch */
var inflectionOf = require('./check_candidates.js').inflectionOf;
var REV_OK = { ha: 1, nestle: 1, fence: 1, discus: 1, sometime: 1, pant: 1, mrs: 1, wicked: 1 };
var ALL = {};
Object.keys(EXIST).forEach(function (k) { ALL[k] = 1; });
Object.keys(seen).forEach(function (k) { ALL[k] = 1; });
Object.keys(seen).forEach(function (k) {
  var b = inflectionOf(k, ALL);
  if (b && b !== k && !REV_OK[k]) { errors.push(seen[k] + ' regular inflection of "' + b + '": ' + k); }
  /* reverse: the plural/-ed/-ing form is already shipped, so the base is not new */
  var rev = [k + 's', k + 'es', k + 'ing', k.replace(/e$/, '') + 'ing'];
  if (/y$/.test(k)) { rev.push(k.slice(0, -1) + 'ies'); }
  /* different words that only look like inflections: ha/has, nestle/nestling (baby bird),
     fence/fencing (sport), discus/discuss, sometime/sometimes, pant/pants, mrs/mr, wicked/wick */
  if (REV_OK[k]) { rev = []; }
  for (var r = 0; r < rev.length; r++) {
    if (EXIST[rev[r]]) { errors.push(seen[k] + ' base form of shipped "' + rev[r] + '": ' + k); break; }
  }
});

if (errors.length) {
  console.error(errors.join('\n'));
  console.error('\n' + errors.length + ' error(s). Nothing written.');
  process.exit(1);
}

/* remove old output, emit fresh files */
fs.readdirSync(ROOT).filter(function (f) { return /^data-v12-.*\.js$/.test(f); })
  .forEach(function (f) { fs.unlinkSync(path.join(ROOT, f)); });
var total = 0, files = [];
worlds.forEach(function (w, i) {
  var nn = (i < 9 ? '0' : '') + (i + 1);
  var file = 'data-v12-' + nn + '.js';
  var L = [];
  L.push('/* Word Adventure data file. V1.2.0 expansion (hand-written examples); ES5-safe UMD. */');
  L.push('(function(){');
  L.push('  var WORLD = {');
  L.push("    id: 'wv-" + nn + "',");
  L.push("    key: '" + esc(w.key) + "',");
  L.push("    name_en: '" + esc(w.name_en) + "',");
  L.push("    name_zh: '" + esc(w.name_zh) + "',");
  L.push("    emoji: '" + esc(w.emoji) + "',");
  L.push("    group: 'cartoon',");
  L.push('    star_req: 0,');
  L.push('    words: [');
  L.push(w.words.map(function (e) {
    return "      { word: '" + esc(e.word) + "', meaning: '" + esc(e.meaning) + "', syllables: '" + esc(e.syllables) +
      "', sentence: '" + esc(e.sentence) + "', sentence_zh: '" + esc(e.sentence_zh) + "', emoji: '" + esc(e.emoji) + "' }";
  }).join(',\n'));
  L.push('    ]');
  L.push('  };');
  L.push("  var root = (typeof window !== 'undefined') ? window : (typeof global !== 'undefined' ? global : this);");
  L.push('  if (!root.WORLDS) { root.WORLDS = []; }');
  L.push('  root.WORLDS.push(WORLD);');
  L.push("  if (typeof module !== 'undefined' && module.exports) { module.exports = WORLD; }");
  L.push('})();');
  fs.writeFileSync(path.join(ROOT, file), L.join('\n') + '\n');
  files.push(file);
  total += w.words.length;
  console.log(file + '  ' + w.key + '  ' + w.words.length);
});
console.log('\nV1.2.0 worlds: ' + worlds.length + ', new unique words: ' + total);
fs.writeFileSync(path.join(__dirname, 'v12_files.json'), JSON.stringify(files, null, 1) + '\n');

/* V1.2.0 dev tool (NOT shipped to the runtime): screen candidate words before
   writing entries. Reads a text file of whitespace-separated words (lines starting
   with '#' are theme headers) and reports which are new, which already exist
   (case-insensitive exact match), and which are only regular inflections
   (-s/-es/-ies/-ed/-d/-ing) of a word that already exists.

   Run: node tools/check_candidates.js candidates.txt
*/
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');

global.window = {};
fs.readdirSync(ROOT).filter(function (f) { return /^data.*\.js$/.test(f); }).sort()
  .forEach(function (f) { require(path.join(ROOT, f)); });
var EXIST = {};
(global.window.WORLDS || []).forEach(function (w) {
  (w.words || []).forEach(function (e) { EXIST[String(e.word).toLowerCase()] = w.key; });
});

function inflectionOf(w, set) {
  var c = [];
  if (/ies$/.test(w)) { c.push(w.slice(0, -3) + 'y'); }
  if (/es$/.test(w)) { c.push(w.slice(0, -2)); }
  if (/s$/.test(w)) { c.push(w.slice(0, -1)); }
  if (/ied$/.test(w)) { c.push(w.slice(0, -3) + 'y'); }
  if (/ed$/.test(w)) { c.push(w.slice(0, -2), w.slice(0, -1)); }
  if (/(.)\1ed$/.test(w)) { c.push(w.slice(0, -3)); }
  if (/ing$/.test(w)) { c.push(w.slice(0, -3), w.slice(0, -3) + 'e'); }
  if (/(.)\1ing$/.test(w)) { c.push(w.slice(0, -4)); }
  for (var i = 0; i < c.length; i++) { if (c[i].length > 1 && set[c[i]]) { return c[i]; } }
  return null;
}

module.exports = { EXIST: EXIST, inflectionOf: inflectionOf };

if (require.main === module) {
  var txt = fs.readFileSync(process.argv[2], 'utf8');
  var seen = {}, theme = '?', out = {}, exists = [], infl = [], dup = [], total = 0;
  txt.split('\n').forEach(function (line) {
    line = line.trim();
    if (!line) { return; }
    if (line.charAt(0) === '#') { theme = line.slice(1).trim(); out[theme] = []; return; }
    line.split(/\s+/).forEach(function (w) {
      w = w.toLowerCase(); total++;
      if (seen[w]) { dup.push(w + '(' + seen[w] + ')'); return; }
      seen[w] = theme;
      if (EXIST[w]) { exists.push(w); return; }
      var b = inflectionOf(w, EXIST);
      if (b) { infl.push(w + '<' + b); return; }
      out[theme].push(w);
    });
  });
  var n = 0;
  Object.keys(out).forEach(function (t) { n += out[t].length; console.log('# ' + t + ' (' + out[t].length + ')\n' + out[t].join(' ')); });
  console.log('\nCANDIDATES ' + total + ' | NEW ' + n + ' | EXIST ' + exists.length + ' | INFLECTION ' + infl.length + ' | DUP ' + dup.length);
  console.log('EXIST: ' + exists.join(' '));
  console.log('INFL: ' + infl.join(' '));
  console.log('DUP: ' + dup.join(' '));
}

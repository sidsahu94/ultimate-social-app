// backend/controllers/tagSuggestionController.js
const fs = require('fs');
const path = require('path');

const stop = new Set(['the','a','and','of','to','in','for','on','is','with','that','this','it','an','as','are']);
let bannedWords = new Set();
try {
  const bwPath = path.join(__dirname, '../config/banned-words.txt');
  if (fs.existsSync(bwPath)) {
    bannedWords = new Set(
      fs.readFileSync(bwPath, 'utf8')
        .split(/\r?\n/)
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean)
    );
  }
} catch (_) {}

exports.suggest = async (req,res)=>{
  const txt = (req.body.text||'').toLowerCase();
  const tags = new Set();
  (txt.match(/#[\p{L}\p{N}_]+/gu) || []).forEach(h => {
    const clean = h.slice(1);
    if (!/^\d+$/.test(clean) && !bannedWords.has(clean)) tags.add(clean);
  });
  const words = txt.replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(Boolean);
  const freq = {};
  for (const w of words) {
    if (w.length < 3 || /^\d+$/.test(w)) continue;
    if (stop.has(w) || bannedWords.has(w)) continue;
    freq[w] = (freq[w]||0)+1;
  }
  const candidates = Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,6).map(x=>x[0]);
  candidates.forEach(c => tags.add(c));
  res.json({ suggestions: Array.from(tags).slice(0,8) });
};

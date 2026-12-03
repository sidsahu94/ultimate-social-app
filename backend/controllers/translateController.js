// backend/controllers/translateController.js
const translateCache = new Map();

exports.translate = async (req, res) => {
  try {
    const { text, to, targetLang } = req.body;
    const rawTarget = String(to || targetLang || 'en').trim().slice(0, 8);
    const target = /^[a-z]{2}(-[a-zA-Z]{2})?$/.test(rawTarget) ? rawTarget : 'en';
    if (!text) return res.json({ text: '', translatedText: '' });

    const cleanText = String(text).slice(0, 1000);
    const cacheKey = `${target}:${cleanText}`;
    const cached = translateCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ text: cached.val, translatedText: cached.val });
    }

    const saveAndReturn = (val) => {
      if (translateCache.size > 500) {
        const oldest = translateCache.keys().next().value;
        translateCache.delete(oldest);
      }
      translateCache.set(cacheKey, { val, expiresAt: Date.now() + 3600 * 1000 });
      return res.json({ text: val, translatedText: val });
    };

    const LT = process.env.LT_URL;
    if (LT) {
      const r = await fetch(`${LT}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: cleanText,
          source: 'auto',
          target,
          format: 'text',
          ...(process.env.LT_API_KEY ? { api_key: process.env.LT_API_KEY } : {}),
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data = await r.json();
        const result = data.translatedText || cleanText;
        return saveAndReturn(result);
      }
    }

    // Fallback to open MyMemory public translation API when LT_URL/key is unavailable
    const mmRes = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanText.slice(0, 500))}&langpair=autodetect|${encodeURIComponent(target)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (mmRes.ok) {
      const mmData = await mmRes.json();
      const translated = mmData?.responseData?.translatedText;
      if (translated && !/INVALID/i.test(translated)) {
        return saveAndReturn(translated);
      }
    }

    return res.json({ text: cleanText, translatedText: cleanText });
  } catch (e) {
    return res.json({ text: req.body?.text || '', translatedText: req.body?.text || '' });
  }
};

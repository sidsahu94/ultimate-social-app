// backend/controllers/translateController.js
exports.translate = async (req, res) => {
  try {
    const { text, to, targetLang } = req.body;
    const target = String(to || targetLang || 'en').slice(0, 5);
    if (!text) return res.json({ text: '', translatedText: '' });

    const LT = process.env.LT_URL;
    if (LT) {
      const r = await fetch(`${LT}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: text,
          source: 'auto',
          target,
          format: 'text',
          ...(process.env.LT_API_KEY ? { api_key: process.env.LT_API_KEY } : {}),
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const data = await r.json();
        const result = data.translatedText || text;
        return res.json({ text: result, translatedText: result });
      }
    }

    // Fallback to open MyMemory public translation API when LT_URL/key is unavailable
    const mmRes = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(String(text).slice(0, 500))}&langpair=autodetect|${encodeURIComponent(target)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (mmRes.ok) {
      const mmData = await mmRes.json();
      const translated = mmData?.responseData?.translatedText;
      if (translated && !/INVALID/i.test(translated)) {
        return res.json({ text: translated, translatedText: translated });
      }
    }

    return res.json({ text, translatedText: text });
  } catch (e) {
    return res.json({ text: req.body?.text || '', translatedText: req.body?.text || '' });
  }
};

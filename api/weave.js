const hits = new Map();
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ip = (req.headers['x-forwarded-for'] || 'unknown').split(',')[0];
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600000);
  if (arr.length >= 20) return res.status(429).json({ error: 'Too many packs this hour. Please wait.' });
  arr.push(now); hits.set(ip, arr);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'Server not configured' });
  const prompt = String((req.body && req.body.prompt) || '').slice(0, 12000);
  if (!prompt) return res.status(400).json({ error: 'No prompt' });
  try {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 8192, responseMimeType: 'application/json' }
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: 'AI service error' });
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!text) return res.status(502).json({ error: 'Empty AI reply' });
    res.json({ content: text });
  } catch (e) {
    res.status(502).json({ error: 'AI service unreachable' });
  }
};

const hits = new Map();
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: JSON.stringify({ error: 'POST only' }) };
  const ip = (event.headers['x-forwarded-for'] || 'unknown').split(',')[0];
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600000);
  if (arr.length >= 20) return { statusCode: 429, body: JSON.stringify({ error: 'Too many packs this hour. Please wait.' }) };
  arr.push(now); hits.set(ip, arr);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { statusCode: 500, body: JSON.stringify({ error: 'Server not configured' }) };
  let prompt = '';
  try { prompt = String((JSON.parse(event.body || '{}').prompt) || '').slice(0, 12000); } catch (e) {}
  if (!prompt) return { statusCode: 400, body: JSON.stringify({ error: 'No prompt' }) };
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
    if (!r.ok) return { statusCode: 502, body: JSON.stringify({ error: 'AI service error', status: r.status, detail: String(data?.error?.message || '').slice(0,200) }) };
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!text) return { statusCode: 502, body: JSON.stringify({ error: 'Empty AI reply' }) };
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text }) };
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: 'AI service unreachable' }) };
  }
};

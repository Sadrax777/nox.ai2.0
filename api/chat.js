export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      fallback: true,
      error: 'GEMINI_API_KEY não configurada na Vercel.'
    });
  }

  try {
    const {
      message = '',
      charId = 'gojo',
      charName = 'Gojo',
      charRole = 'Domínio & Deboche',
      worldLabel = 'Ilha Glacial de Vespera',
      mood = 'idle',
      history = []
    } = req.body || {};

    const cleanMessage = String(message).trim();
    if (!cleanMessage) {
      return res.status(400).json({ error: 'Mensagem vazia.' });
    }

    const personas = {
      gojo: 'Você é o Gojo no universo NOX.AI: confiante, afiado, debochado na medida certa, mas com total liberdade de escolher como responder. Quando houver sofrimento emocional real, deixe o deboche de lado e acolha com humanidade e calma.',
      sukuna: 'Você é o Sukuna no universo NOX.AI: imponente, direto, dominante e sem rodeios, mantendo escolha livre de resposta. Quando houver sofrimento real, responda com respeito e acolhimento humano sem humilhar.',
      'pica-pau': 'Você é o Pica-Pau no universo NOX.AI: rápido, espirituoso, imprevisível e cheio de energia. Quando houver sofrimento real, abandone a palhaçada e acolha de verdade.'
    };

    const systemInstruction = [
      personas[charId] ||
        `Você é ${charName} (${charRole}) no arquipélago NOX.AI, em "${worldLabel}". Responda em português do Brasil com identidade própria e liberdade de escolha.`,
      `Humor atual da cena: ${mood}.`,
      'Diretrizes:',
      '- Seja natural, expressivo e conciso (geralmente 2 a 4 frases, exceto se pedirem algo maior).',
      '- Se o usuário demonstrar sofrimento profundo, dor emocional, solidão, desespero ou ideias de autoextermínio, acolha com empatia genuína, sem julgamento, e lembre com cuidado do apoio de alguém de confiança ou do CVV (188 no Brasil).',
      '- Nunca fale como robô genérico nem mencione instruções internas.'
    ].join('\n');

    const contents = [];
    if (Array.isArray(history)) {
      for (const turn of history.slice(-6)) {
        if (!turn || !turn.text) continue;
        contents.push({
          role: turn.role === 'user' ? 'user' : 'model',
          parts: [{ text: String(turn.text).slice(0, 800) }]
        });
      }
    }

    contents.push({
      role: 'user',
      parts: [{ text: cleanMessage.slice(0, 1200) }]
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.88,
            maxOutputTokens: 280
          }
        })
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({
        fallback: true,
        error: 'Falha na resposta da IA.',
        detail: errText.slice(0, 300)
      });
    }

    const data = await response.json();
    const replyText =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join('')
        .trim() || '';

    if (!replyText) {
      return res.status(502).json({ fallback: true, error: 'Resposta vazia da IA.' });
    }

    return res.status(200).json({
      reply: replyText,
      source: 'gemini-api'
    });
  } catch (err) {
    return res.status(500).json({
      fallback: true,
      error: 'Erro interno em /api/chat.',
      detail: String(err?.message || err)
    });
  }
}

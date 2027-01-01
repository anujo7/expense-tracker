// Plain .js: see api/utils/email.js for why.
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'deepseek/deepseek-chat:free'

// messages: [{ role: 'system' | 'user' | 'assistant', content: string }]
// Returns the reply text, or null when unconfigured or the call fails.
export async function chatCompletion(messages, { maxTokens = 300, timeoutMs = 12000 } = {}) {
  if (!OPENROUTER_API_KEY) return null

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173',
        'X-Title': 'Expense Tracker',
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages,
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
    })

    if (!res.ok) {
      console.error('OpenRouter error:', await res.text())
      return null
    }

    const data = await res.json()
    return data.choices?.[0]?.message?.content?.trim() || null
  } catch (err) {
    console.error('OpenRouter failed:', err)
    return null
  }
}

export function generateAIInsights(prompt) {
  return chatCompletion([
    {
      role: 'system',
      content: 'You are a personal finance assistant. Give concise, actionable insights in 2-3 short bullet points. Use plain text only, no markdown, no bold. Keep it under 180 words. Be direct and slightly witty.',
    },
    { role: 'user', content: prompt },
  ])
}

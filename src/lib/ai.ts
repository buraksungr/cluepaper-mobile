import { PROVIDER_META, makeQuestion } from '../data';
import type { CompetitionType, Difficulty, GenerationResult, Project, ProviderConfig, ProviderId, Question, UsedRecord } from '../types';
import { isDuplicateQuestion, normalizeAnswer, validateQuestionShape } from './questionQuality';

interface ProviderRequestOptions {
  json?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
}

async function fetchWithTimeout(url: string, init: RequestInit, externalSignal: AbortSignal | undefined, timeout = 45_000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort('timeout'), timeout);
  const abort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', abort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abort);
  }
}

async function responseError(response: Response): Promise<Error> {
  let detail = '';
  try {
    const body = await response.json() as { error?: { message?: string } | string; message?: string };
    detail = typeof body.error === 'string' ? body.error : body.error?.message ?? body.message ?? '';
  } catch {
    detail = '';
  }
  return new Error(`HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`);
}

export async function requestProvider(
  provider: ProviderId,
  config: ProviderConfig,
  prompt: string,
  options: ProviderRequestOptions = {},
): Promise<string> {
  if (!config.apiKey.trim()) throw new Error(`${PROVIDER_META[provider].name} API anahtarı eksik.`);
  const maxTokens = options.maxTokens ?? 5000;
  let response: Response;

  if (provider === 'gemini') {
    response = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey.trim() },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.75,
            maxOutputTokens: maxTokens,
            ...(options.json === false ? {} : { responseMimeType: 'application/json' }),
          },
        }),
      },
      options.signal,
    );
    if (!response.ok) throw await responseError(response);
    const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini boş bir yanıt döndürdü.');
    return text;
  }

  if (provider === 'cloudflare') {
    if (!config.accountId?.trim()) throw new Error('Cloudflare Account ID eksik.');
    const model = config.model.startsWith('@') ? config.model : `@cf/${config.model}`;
    response = await fetchWithTimeout(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId.trim())}/ai/run/${model.split('/').map(encodeURIComponent).join('/')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey.trim()}` },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: 'Bilgi yarışması içerik editörüsün. Yalnızca istenen biçimde yanıt ver.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: maxTokens,
        }),
      },
      options.signal,
    );
    if (!response.ok) throw await responseError(response);
    const data = await response.json() as { success?: boolean; result?: { response?: string }; errors?: Array<{ message?: string }> };
    if (!data.result?.response) throw new Error(data.errors?.[0]?.message || 'Cloudflare boş bir yanıt döndürdü.');
    return data.result.response;
  }

  const endpoint = provider === 'groq'
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
      ...(provider === 'openrouter' ? { 'X-Title': 'Paper Reel Studio' } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: 'Deneyimli bir Türkçe bilgi yarışması editörüsün. Yanıtında yalnızca geçerli JSON üret.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.75,
      max_tokens: maxTokens,
    }),
  }, options.signal);
  if (!response.ok) throw await responseError(response);
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) throw new Error(`${PROVIDER_META[provider].name} boş bir yanıt döndürdü.`);
  return text;
}

function buildPrompt(
  type: CompetitionType,
  topic: string,
  difficulty: Difficulty,
  count: number,
  excluded: string[],
): string {
  const common = `${count} adet Türkçe, özgün ve doğrulanabilir bilgi yarışması sorusu üret. Konu: ${topic}. Zorluk: ${difficulty}. Cevabı soru metninde, ipucunda veya açıklamada ASLA doğrudan ya da küçük bir yazım varyantıyla geçirme. Aynı gerçeği yalnızca farklı sözcüklerle soran tekrarlar üretme. Sorular kısa, mobil videoda okunabilir ve kültürel açıdan tarafsız olsun.`;
  const format = type === 'quiz'
    ? `Her sorunun tam 4 seçeneği olsun. "answer" seçeneklerden biriyle birebir aynı olmalı. JSON şeması: [{"question":"...","answer":"...","options":["...","...","...","..."],"hint":"cevabı ele vermeyen kısa ipucu","explanation":"cevabı tekrarlamayan kısa bilgi"}]`
    : type === 'duel'
      ? `Her soruda karşılaştırılabilir iki gerçek varlık olsun. Soru tek bir ölçüte dayansın. "answer" iki seçenekten biriyle birebir aynı olmalı. JSON şeması: [{"question":"Hangisinin ... daha ...?","answer":"...","options":["A varlığı","B varlığı"],"hint":"","explanation":"cevabı tekrarlamayan kısa bilgi"}]`
      : `Kare bulmaca için kısa ipucu cümleleri ve TÜRKÇE BÜYÜK HARFLİ, boşluksuz, en fazla 14 harfli tek kelime cevaplar üret. "question" alanı bulmaca ipucudur; "hint" alanını boş bırak. Yönleri sırayla across/down seç. JSON şeması: [{"question":"...","answer":"TEKKELIME","direction":"across","hint":"","explanation":""}]`;
  const exclusions = excluded.length
    ? `\nŞu daha önce kullanılmış veya mevcut içeriklerle aynı ya da çok benzer sorular üretme:\n${excluded.slice(0, 45).map((item) => `- ${item}`).join('\n')}`
    : '';
  return `${common}\n${format}${exclusions}\nYalnızca JSON dizisi döndür; kod bloğu, başlık veya ek açıklama yazma.`;
}

function parseJsonArray(raw: string): unknown[] {
  const cleaned = raw.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Yanıt geçerli bir JSON dizisi içermiyor.');
  const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
  if (!Array.isArray(parsed)) throw new Error('Yanıt JSON dizisi değil.');
  return parsed;
}

function asString(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function coerceQuestions(raw: unknown[], type: CompetitionType, difficulty: Difficulty, startNumber: number): Question[] {
  return raw.slice(0, 30).map((item, index) => {
    const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawOptions = Array.isArray(record.options) ? record.options.map(asString).filter(Boolean) : [];
    const direction = asString(record.direction).toLocaleLowerCase('tr-TR') === 'down' ? 'down' : 'across';
    return makeQuestion(type, {
      prompt: asString(record.question ?? record.prompt),
      answer: type === 'crossword' ? asString(record.answer).toLocaleUpperCase('tr-TR').replace(/[.\-_,;:!?]/g, '') : asString(record.answer),
      options: rawOptions,
      hint: asString(record.hint),
      explanation: asString(record.explanation),
      direction,
    }, startNumber + index, difficulty);
  });
}

export async function generateQuestions(input: {
  project: Pick<Project, 'type' | 'topic' | 'difficulty' | 'questions'>;
  count: number;
  providerOrder: ProviderId[];
  providers: Record<ProviderId, ProviderConfig>;
  usedHistory: UsedRecord[];
  signal?: AbortSignal;
  onProvider?: (provider: ProviderId, attempt: number) => void;
}): Promise<GenerationResult> {
  const available = input.providerOrder.filter((provider) => {
    const config = input.providers[provider];
    return config.apiKey.trim() && (provider !== 'cloudflare' || config.accountId?.trim());
  });
  if (!available.length) throw new Error('Önce Ayarlar bölümünden en az bir yapay zekâ sağlayıcısının anahtarını ekleyin.');

  const accepted: Question[] = [];
  const errors: string[] = [];
  let rejected = 0;
  let successfulProvider: ProviderId | undefined;
  const existing = [
    ...input.project.questions.map((question) => ({ prompt: question.prompt, answer: question.answer })),
    ...input.usedHistory.map((record) => ({ prompt: record.normalizedPrompt, answer: record.answer })),
  ];

  for (const provider of available) {
    for (let attempt = 1; attempt <= 2 && accepted.length < input.count; attempt += 1) {
      if (input.signal?.aborted) throw new DOMException('Üretim iptal edildi.', 'AbortError');
      input.onProvider?.(provider, attempt);
      const needed = input.count - accepted.length;
      const exclusions = [
        ...existing.map((item) => `${item.prompt} → ${item.answer}`),
        ...accepted.map((question) => `${question.prompt} → ${question.answer}`),
      ];
      try {
        const raw = await requestProvider(
          provider,
          input.providers[provider],
          buildPrompt(input.project.type, input.project.topic, input.project.difficulty, Math.max(needed + 1, 2), exclusions),
          { signal: input.signal },
        );
        const candidates = coerceQuestions(parseJsonArray(raw), input.project.type, input.project.difficulty, accepted.length + 1);
        for (const candidate of candidates) {
          if (accepted.length >= input.count) break;
          const shapeErrors = validateQuestionShape(candidate);
          const duplicatePool = [...existing, ...accepted];
          if (shapeErrors.length || isDuplicateQuestion(candidate, duplicatePool)) {
            rejected += 1;
            continue;
          }
          candidate.number = accepted.length + 1;
          accepted.push(candidate);
        }
        if (accepted.length) successfulProvider = provider;
      } catch (error) {
        if (input.signal?.aborted) throw error;
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
        errors.push(`${PROVIDER_META[provider].name}: ${message}`);
        break;
      }
    }
    if (accepted.length >= input.count) break;
  }

  if (!accepted.length) {
    const detail = errors.length ? ` ${errors.slice(0, 2).join(' • ')}` : ' Üretilen içerikler kalite veya tekrar kontrolünden geçemedi.';
    throw new Error(`Sorular üretilemedi.${detail}`);
  }
  return { questions: accepted, provider: successfulProvider, rejected, errors };
}

export async function testProvider(provider: ProviderId, config: ProviderConfig): Promise<string> {
  await requestProvider(provider, config, 'Bu bir bağlantı testidir. Yalnızca TAMAM yaz.', { json: false, maxTokens: 24 });
  return `${PROVIDER_META[provider].name} bağlantısı çalışıyor.`;
}

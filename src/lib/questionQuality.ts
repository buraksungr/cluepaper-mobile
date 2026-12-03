import type { Question, UsedRecord } from '../types';

const TURKISH_MAP: Record<string, string> = {
  ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i',
  ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
};

export function normalizeTurkish(value: string): string {
  return value
    .replace(/[çÇğĞıIİöÖşŞüÜ]/g, (char) => TURKISH_MAP[char] ?? char)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('tr-TR');
}

export function normalizeWords(value: string): string[] {
  return normalizeTurkish(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function normalizeAnswer(value: string): string {
  return normalizeWords(value).join('');
}

export function questionFingerprint(prompt: string, answer: string): string {
  return `${normalizeWords(prompt).join(' ')}::${normalizeAnswer(answer)}`;
}

function stems(value: string): Set<string> {
  const result = new Set<string>();
  for (const word of normalizeWords(value)) {
    if (word.length < 4) continue;
    // Conservative stems catch simple Turkish plural/possessive variations without
    // treating unrelated short words as equivalent.
    result.add(word);
    if (word.length >= 6) result.add(word.slice(0, -1));
    if (word.length >= 7) result.add(word.slice(0, -2));
  }
  return result;
}

export interface LeakIssue {
  field: 'prompt' | 'hint' | 'explanation';
  reason: string;
}

export function findAnswerLeaks(question: Pick<Question, 'prompt' | 'answer' | 'hint' | 'explanation'>): LeakIssue[] {
  const answer = normalizeAnswer(question.answer);
  if (answer.length < 2) return [];
  const answerTokens = normalizeWords(question.answer).filter((token) => token.length > 1);
  const answerStems = stems(question.answer);
  const issues: LeakIssue[] = [];
  const fields = [
    ['prompt', question.prompt],
    ['hint', question.hint],
    ['explanation', question.explanation],
  ] as const;

  for (const [field, raw] of fields) {
    const compact = normalizeAnswer(raw);
    const tokens = normalizeWords(raw);
    const tokenStems = stems(raw);
    let reason = '';

    if (compact.includes(answer)) {
      reason = 'Cevap bu alanda doğrudan geçiyor.';
    } else if (answerTokens.length > 1 && answerTokens.every((token) => tokens.includes(token))) {
      reason = 'Cevabın bütün kelimeleri bu alanda açıkça yer alıyor.';
    } else {
      const overlap = [...answerStems].filter((stem) => stem.length >= 5 && tokenStems.has(stem));
      if (overlap.length > 0) reason = 'Cevabın bir kelime varyantı bu alanda ele veriliyor.';
    }

    // Turkish consonant lenition: kitap → kitabı, ağaç → ağacı, renk → rengi.
    // Checking the transformed stem avoids broad four-letter prefix false positives.
    if (!reason && answerTokens.length === 1) {
      const word = answerTokens[0];
      const replacements: Record<string, string> = { p: 'b', c: 'c', k: 'g', t: 'd' };
      const final = word.slice(-1);
      const replacement = replacements[final];
      if (replacement && word.length >= 4) {
        const changedStem = `${word.slice(0, -1)}${replacement}`;
        if (tokens.some((token) => token.length > changedStem.length && token.startsWith(changedStem))) {
          reason = 'Cevabın ünsüz değişimli bir hâli bu alanda ele veriliyor.';
        }
      }
    }

    if (reason) issues.push({ field, reason });
  }
  return issues;
}

export function hasAnswerLeak(question: Pick<Question, 'prompt' | 'answer' | 'hint' | 'explanation'>): boolean {
  return findAnswerLeaks(question).length > 0;
}

function trigrams(value: string): Set<string> {
  const normalized = normalizeWords(value).join(' ');
  if (normalized.length < 3) return new Set([normalized]);
  const grams = new Set<string>();
  for (let index = 0; index <= normalized.length - 3; index += 1) {
    grams.add(normalized.slice(index, index + 3));
  }
  return grams;
}

export function textSimilarity(a: string, b: string): number {
  const left = trigrams(a);
  const right = trigrams(b);
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  left.forEach((gram) => { if (right.has(gram)) intersection += 1; });
  return (2 * intersection) / (left.size + right.size);
}

export function isDuplicateQuestion(
  candidate: Pick<Question, 'prompt' | 'answer'>,
  existing: Array<Pick<Question, 'prompt' | 'answer'>>,
  threshold = 0.84,
): boolean {
  const fingerprint = questionFingerprint(candidate.prompt, candidate.answer);
  return existing.some((item) => {
    if (questionFingerprint(item.prompt, item.answer) === fingerprint) return true;
    const sameAnswer = normalizeAnswer(item.answer) === normalizeAnswer(candidate.answer);
    const promptSimilarity = textSimilarity(item.prompt, candidate.prompt);
    return promptSimilarity >= threshold || (sameAnswer && promptSimilarity >= 0.68);
  });
}

export function usedRecordsToQuestions(records: UsedRecord[]): Array<Pick<Question, 'prompt' | 'answer'>> {
  return records.map((record) => ({ prompt: record.normalizedPrompt, answer: record.answer }));
}

export function validateQuestionShape(question: Question): string[] {
  const errors: string[] = [];
  if (!question.prompt.trim()) errors.push('Soru metni boş.');
  if (!question.answer.trim()) errors.push('Cevap boş.');
  if (question.type === 'quiz') {
    if (question.options.length !== 4 || question.options.some((option) => !option.trim())) {
      errors.push('Dört seçeneğin tamamı doldurulmalı.');
    } else if (!question.options.some((option) => normalizeAnswer(option) === normalizeAnswer(question.answer))) {
      errors.push('Doğru cevap seçeneklerden biriyle eşleşmiyor.');
    }
  }
  if (question.type === 'duel') {
    if (question.options.length !== 2 || question.options.some((option) => !option.trim())) {
      errors.push('İki düello seçeneği de doldurulmalı.');
    } else if (!question.options.some((option) => normalizeAnswer(option) === normalizeAnswer(question.answer))) {
      errors.push('Doğru cevap A veya B seçeneğiyle eşleşmiyor.');
    }
  }
  if (question.type === 'crossword' && /\s/.test(question.answer.trim())) {
    errors.push('Bulmaca cevabı tek kelime olmalı.');
  }
  errors.push(...findAnswerLeaks(question).map((issue) => `${issue.field === 'prompt' ? 'Soru' : issue.field === 'hint' ? 'İpucu' : 'Açıklama'}: ${issue.reason}`));
  return errors;
}

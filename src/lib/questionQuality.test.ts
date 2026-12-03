import { describe, expect, it } from 'vitest';
import { createSeedProjects, makeQuestion } from '../data';
import { findAnswerLeaks, isDuplicateQuestion, normalizeAnswer, normalizeTurkish, validateQuestionShape } from './questionQuality';

const base = { prompt: '', answer: 'TABAK', hint: '', explanation: '' };

describe('Türkçe normalizasyon ve cevap sızıntısı', () => {
  it('Türkçe karakterleri ve büyük harfleri normalize eder', () => {
    expect(normalizeTurkish('IĞDIR İzmir ŞÜKRİYE')).toBe('igdir izmir sukriye');
    expect(normalizeAnswer('  Kış, Oyunları! ')).toBe('kisoyunlari');
  });

  it('doğrudan, noktalı ve büyük/küçük yazımlı cevapları yakalar', () => {
    expect(findAnswerLeaks({ ...base, hint: 'Ta-bak burada geçiyor.' })).toHaveLength(1);
    expect(findAnswerLeaks({ ...base, prompt: 'tabak hangi sofra ürünüdür?' })[0]?.field).toBe('prompt');
  });

  it('basit Türkçe kelime varyantlarını da reddeder', () => {
    expect(findAnswerLeaks({ prompt: '', answer: 'KİTAP', hint: 'Kitabı raftan al.', explanation: '' })).toHaveLength(1);
  });

  it('güvenli ipuçlarını yanlış pozitif olarak işaretlemez', () => {
    expect(findAnswerLeaks({ ...base, hint: 'Kahvaltı sofrasında işe yarar.' })).toHaveLength(0);
  });

  it('benzer ve farklı yazımlı soruları tekrar sayar', () => {
    const candidate = { prompt: 'Rönesansın başkenti hangi şehirdir?', answer: 'Floransa' };
    const existing = [{ prompt: 'Rönesans’ın başkenti hangi şehirdir?', answer: 'FLORANSA' }];
    expect(isDuplicateQuestion(candidate, existing)).toBe(true);
  });
});

describe('örnek içerik kalitesi', () => {
  it('bütün başlangıç soruları editör doğrulamasından geçer', () => {
    const projects = createSeedProjects();
    const failures = projects.flatMap((project) => project.questions.map((question) => ({ question, errors: validateQuestionShape(question) }))).filter((item) => item.errors.length);
    expect(failures).toEqual([]);
  });

  it('yanlış seçenek-cevap eşleşmesini reddeder', () => {
    const question = makeQuestion('quiz', { prompt: 'Hangi gezegen daha büyüktür?', answer: 'Jüpiter', options: ['Mars', 'Venüs', 'Dünya', 'Merkür'] }, 1);
    expect(validateQuestionShape(question).some((error) => error.includes('eşleşmiyor'))).toBe(true);
  });
});

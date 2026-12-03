import type { WorkBook } from 'xlsx';
import { makeQuestion } from '../data';
import type { CompetitionType, Difficulty, Question } from '../types';
import { isDuplicateQuestion, normalizeAnswer, normalizeTurkish, validateQuestionShape } from './questionQuality';

const ALIASES = {
  question: ['soru', 'soru metni', 'question', 'question text', 'clue', 'bulmaca sorusu', 'ipucu sorusu'],
  answer: ['cevap', 'answer', 'dogru cevap', 'correct answer', 'correct', 'yanit'],
  hint: ['ipucu', 'hint', 'yardimci ipucu'],
  explanation: ['aciklama', 'explanation', 'bilgi', 'detail'],
  options: ['secenekler', 'options', 'choices'],
  direction: ['yon', 'direction', 'yatay dikey'],
  optionA: ['a', 'a secenegi', 'option a', 'optiona', 'secenek a'],
  optionB: ['b', 'b secenegi', 'option b', 'optionb', 'secenek b'],
  optionC: ['c', 'c secenegi', 'option c', 'optionc', 'secenek c'],
  optionD: ['d', 'd secenegi', 'option d', 'optiond', 'secenek d'],
} as const;

function normalizedHeader(value: unknown): string {
  return normalizeTurkish(String(value ?? '')).replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function findHeaderIndex(headers: unknown[], aliases: readonly string[]): number {
  return headers.findIndex((header) => aliases.includes(normalizedHeader(header)));
}

function cell(row: unknown[], index: number): string {
  return index >= 0 ? String(row[index] ?? '').trim() : '';
}

export interface ImportResult {
  questions: Question[];
  errors: string[];
  rejected: number;
}

export async function importQuestionFile(
  file: File,
  type: CompetitionType,
  difficulty: Difficulty,
  existing: Array<Pick<Question, 'prompt' | 'answer'>> = [],
): Promise<ImportResult> {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error('Yalnızca .xlsx, .xls veya .csv dosyası seçin.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Dosya 12 MB sınırını aşıyor.');
  const buffer = await file.arrayBuffer();
  const XLSX = await import('xlsx');
  let workbook: WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', raw: false, cellDates: false });
  } catch {
    throw new Error('Dosya okunamadı. Şifresiz ve geçerli bir Excel/CSV dosyası olduğundan emin olun.');
  }
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error('Dosyada okunabilir bir çalışma sayfası bulunamadı.');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], { header: 1, defval: '', blankrows: false, raw: false });
  if (!rows.length) throw new Error('Dosya boş görünüyor.');

  let headerRowIndex = 0;
  let bestScore = -1;
  rows.slice(0, 8).forEach((row, index) => {
    const score = Object.values(ALIASES).reduce((total, aliases) => total + (findHeaderIndex(row, aliases) >= 0 ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; headerRowIndex = index; }
  });
  if (bestScore < 2) throw new Error('Soru ve cevap sütunları algılanamadı. Örnek CSV şablonundaki başlıkları kullanabilirsiniz.');
  const headers = rows[headerRowIndex];
  const indices = Object.fromEntries(Object.entries(ALIASES).map(([key, aliases]) => [key, findHeaderIndex(headers, aliases)])) as Record<keyof typeof ALIASES, number>;
  const questions: Question[] = [];
  const errors: string[] = [];
  let rejected = 0;
  const duplicatePool = [...existing];

  rows.slice(headerRowIndex + 1).forEach((row, offset) => {
    const rowNumber = headerRowIndex + offset + 2;
    if (!row.some((value) => String(value ?? '').trim())) return;
    let prompt = cell(row, indices.question);
    let hint = cell(row, indices.hint);
    if (!prompt && type === 'crossword' && hint) { prompt = hint; hint = ''; }
    let answer = cell(row, indices.answer);
    if (!prompt && !answer) { errors.push(`${rowNumber}. satır: Soru ve cevap boş olduğu için atlandı.`); rejected += 1; return; }

    let options = [indices.optionA, indices.optionB, indices.optionC, indices.optionD]
      .map((index) => cell(row, index));
    const combined = cell(row, indices.options);
    if (combined && options.every((option) => !option)) options = combined.split(/[|;]/).map((item) => item.trim());
    if (type === 'duel') options = options.filter(Boolean).slice(0, 2);
    if (type === 'quiz' && options.filter(Boolean).length !== 4) {
      errors.push(`${rowNumber}. satır: Dört ayrı seçenek bulunamadı.`); rejected += 1; return;
    }
    if (type === 'duel' && options.filter(Boolean).length !== 2) {
      errors.push(`${rowNumber}. satır: İki seçenek bulunamadı.`); rejected += 1; return;
    }
    options = options.filter(Boolean);
    if ((type === 'quiz' || type === 'duel') && /^[A-Da-d]$/.test(answer) && options.length >= 2) {
      const optionIndex = answer.toUpperCase().charCodeAt(0) - 65;
      if (options[optionIndex]) answer = options[optionIndex];
    }
    const rawDirection = normalizeTurkish(cell(row, indices.direction));
    const direction = rawDirection.includes('down') || rawDirection.includes('dikey') ? 'down' : rawDirection.includes('across') || rawDirection.includes('yatay') ? 'across' : (questions.length % 2 ? 'down' : 'across');
    const question = makeQuestion(type, {
      prompt,
      answer: type === 'crossword' ? answer.toLocaleUpperCase('tr-TR').replace(/\s+/g, '') : answer,
      options,
      hint,
      explanation: cell(row, indices.explanation),
      direction,
    }, questions.length + 1, difficulty);
    const shapeErrors = validateQuestionShape(question);
    if (shapeErrors.length) {
      errors.push(`${rowNumber}. satır: ${shapeErrors[0]}`); rejected += 1; return;
    }
    if (isDuplicateQuestion(question, duplicatePool)) {
      errors.push(`${rowNumber}. satır: Tekrar veya kullanılmış soru olduğu için alınmadı.`); rejected += 1; return;
    }
    questions.push(question);
    duplicatePool.push(question);
  });

  if (!questions.length) {
    throw new Error(errors.length ? `İçe aktarılabilen soru yok. ${errors.slice(0, 2).join(' ')}` : 'İçe aktarılabilen soru bulunamadı.');
  }
  return { questions, errors, rejected };
}

export function downloadCsvTemplate(type: CompetitionType): void {
  const rows = type === 'crossword'
    ? [
        ['Soru', 'Cevap', 'Yön', 'İpucu', 'Açıklama'],
        ['Rönesans’ın başkenti sayılan İtalyan şehri', 'FLORANSA', 'Yatay', '', ''],
        ['Kahveye atılan tatlandırıcı', 'ŞEKER', 'Yatay', '', ''],
      ]
    : type === 'duel'
      ? [
          ['Soru', 'Cevap', 'A', 'B', 'İpucu', 'Açıklama'],
          ['Hangisinin nüfusu daha fazladır?', 'Balıkesir', 'Balıkesir', 'Van', '', ''],
        ]
      : [
          ['Soru', 'Cevap', 'A', 'B', 'C', 'D', 'İpucu', 'Açıklama'],
          ['Bir günde düşen en çok kar rekoru hangi ülkeye aittir?', 'ABD', 'Kanada', 'Rusya', 'ABD', 'İzlanda', 'Colorado’daki kaydı düşün.', ''],
        ];
  const csv = `\uFEFF${rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `paper-reel-${type}-sablonu.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function answerMatchesOption(question: Question, option: string): boolean {
  return normalizeAnswer(question.answer) === normalizeAnswer(option);
}

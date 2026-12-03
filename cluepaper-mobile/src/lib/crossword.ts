import type { Question } from '../types';
import { normalizeAnswer } from './questionQuality';

export interface CrosswordCell {
  row: number;
  col: number;
  letter: string;
  numbers: number[];
  questionIds: string[];
}

export interface CrosswordLayout {
  cells: Map<string, CrosswordCell>;
  rows: number;
  cols: number;
  minRow: number;
  minCol: number;
}

export function buildCrosswordLayout(questions: Question[]): CrosswordLayout {
  const placed = autoPlaceQuestions(questions);
  const cells = new Map<string, CrosswordCell>();
  let maxRow = 0;
  let maxCol = 0;
  let minRow = Number.POSITIVE_INFINITY;
  let minCol = Number.POSITIVE_INFINITY;

  placed.forEach((question) => {
    const letters = Array.from(normalizeAnswer(question.answer).toLocaleUpperCase('tr-TR'));
    const answerLetters = Array.from(question.answer.replace(/\s/g, '').toLocaleUpperCase('tr-TR'));
    letters.forEach((_, index) => {
      const row = (question.row ?? 0) + (question.direction === 'down' ? index : 0);
      const col = (question.col ?? 0) + (question.direction === 'down' ? 0 : index);
      const key = `${row}:${col}`;
      const existing = cells.get(key);
      const letter = answerLetters[index] ?? '';
      if (existing) {
        if (existing.letter === 'I' && letter === 'İ') existing.letter = letter;
        if (!existing.numbers.includes(question.number) && index === 0) existing.numbers.push(question.number);
        if (!existing.questionIds.includes(question.id)) existing.questionIds.push(question.id);
      } else {
        cells.set(key, { row, col, letter, numbers: index === 0 ? [question.number] : [], questionIds: [question.id] });
      }
      maxRow = Math.max(maxRow, row);
      maxCol = Math.max(maxCol, col);
      minRow = Math.min(minRow, row);
      minCol = Math.min(minCol, col);
    });
  });

  if (!cells.size) return { cells, rows: 1, cols: 1, minRow: 0, minCol: 0 };
  return { cells, rows: maxRow - minRow + 1, cols: maxCol - minCol + 1, minRow, minCol };
}

function canPlace(word: string, row: number, col: number, direction: 'across' | 'down', grid: Map<string, string>): boolean {
  const letters = Array.from(word);
  for (let index = 0; index < letters.length; index += 1) {
    const r = row + (direction === 'down' ? index : 0);
    const c = col + (direction === 'down' ? 0 : index);
    const existing = grid.get(`${r}:${c}`);
    if (existing && existing !== letters[index]) return false;
  }
  return true;
}

export function autoPlaceQuestions(questions: Question[]): Question[] {
  if (!questions.every((question) => Number.isFinite(question.row) && Number.isFinite(question.col) && question.direction)) {
    // Imported or manually written puzzles receive a deterministic, non-overlapping layout.
    const grid = new Map<string, string>();
    const output: Question[] = [];
    const ordered = [...questions].sort((a, b) => normalizeAnswer(b.answer).length - normalizeAnswer(a.answer).length);
    ordered.forEach((source, orderIndex) => {
      const question = { ...source };
      const word = normalizeAnswer(question.answer).toLocaleUpperCase('tr-TR');
      const direction = question.direction ?? (orderIndex % 2 ? 'down' : 'across');
      if (orderIndex === 0) {
        question.row = 0;
        question.col = 0;
      } else {
        let placed = false;
        outer: for (let radius = 1; radius < 30 && !placed; radius += 1) {
          for (let row = 0; row <= radius * 2; row += 1) {
            for (let col = 0; col <= radius * 2; col += 1) {
              const r = direction === 'down' ? row : row * 2;
              const c = direction === 'across' ? col : col * 2;
              if (canPlace(word, r, c, direction, grid)) {
                question.row = r;
                question.col = c;
                placed = true;
                break outer;
              }
            }
          }
        }
        if (!placed) {
          question.row = direction === 'down' ? 0 : orderIndex * 2;
          question.col = direction === 'down' ? orderIndex * 2 : 0;
        }
      }
      const letters = Array.from(word);
      letters.forEach((letter, index) => {
        const row = (question.row ?? 0) + (direction === 'down' ? index : 0);
        const col = (question.col ?? 0) + (direction === 'down' ? 0 : index);
        grid.set(`${row}:${col}`, letter);
      });
      question.direction = direction;
      output.push(question);
    });
    return questions.map((question) => output.find((placed) => placed.id === question.id) ?? question);
  }
  return questions;
}

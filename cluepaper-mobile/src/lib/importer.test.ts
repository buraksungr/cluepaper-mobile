import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { importQuestionFile } from './importer';

function excelFile(rows: unknown[][]): File {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Sorular');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new File([bytes], 'sorular.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

describe('Excel / CSV içe aktarma', () => {
  it('Türkçe sütunları algılar ve hatalı satırlar olmadan geçerli soruyu alır', async () => {
    const file = excelFile([
      ['Soru', 'Cevap', 'A', 'B', 'C', 'D', 'İpucu'],
      ['Türkiye’nin en kalabalık şehri hangisidir?', 'İstanbul', 'İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Marmara Bölgesi’nde'],
      ['Paris hangi ülkenin başkentidir?', 'Paris', 'Paris', 'Lyon', 'Lille', 'Nice', ''],
      ['Seçenekleri eksik soru', 'Ankara', 'Ankara', 'İzmir', '', '', ''],
    ]);
    const result = await importQuestionFile(file, 'quiz', 'Orta');
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].answer).toBe('İstanbul');
    expect(result.rejected).toBe(2);
    expect(result.errors).toHaveLength(2);
  });

  it('bulmacada ipucu sütununu soru olarak kullanabilir', async () => {
    const file = excelFile([
      ['İpucu', 'Cevap', 'Yön'],
      ['Kahveye atılan tatlandırıcı', 'Şeker', 'Yatay'],
    ]);
    const result = await importQuestionFile(file, 'crossword', 'Kolay');
    expect(result.questions[0].prompt).toBe('Kahveye atılan tatlandırıcı');
    expect(result.questions[0].answer).toBe('ŞEKER');
    expect(result.questions[0].direction).toBe('across');
  });

  it('kullanılmış veya aynı soruları ikinci kez içeri almaz', async () => {
    const file = excelFile([
      ['Soru', 'Cevap', 'Yön'],
      ['Kahveye atılan tatlandırıcı', 'Şeker', 'Yatay'],
    ]);
    await expect(importQuestionFile(file, 'crossword', 'Kolay', [{ prompt: 'Kahveye atılan tatlandırıcı', answer: 'ŞEKER' }])).rejects.toThrow('İçe aktarılabilen soru yok');
  });
});

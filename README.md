# Paper Reel Studio Mobile

Mobil öncelikli, kurulabilir PWA olarak geliştirilmiş dikey yarışma videosu stüdyosu.

## Çalıştırma

```bash
npm install
npm run dev
```

Üretim paketi ve testler:

```bash
npm run build
npm test
npm audit
```

## Mimari

- `src/components`: mobil uygulama ekranları ve editör bileşenleri
- `src/lib/video.ts`: üç formatın ortak 1080×1920 canvas çizim ve MediaRecorder üretim motoru
- `src/lib/ai.ts`: Gemini, Groq, OpenRouter ve Cloudflare Workers AI bağlantıları, sağlayıcı yedekleme
- `src/lib/questionQuality.ts`: Türkçe normalizasyon, cevap sızıntısı, varyant ve benzerlik denetimleri
- `src/lib/importer.ts`: gerektiğinde yüklenen XLSX/XLS/CSV içe aktarıcı
- `src/lib/crossword.ts`: kesişimleri koruyan bulmaca yerleşimi
- `src/store.tsx`: localStorage üzerinde proje, sabitleme, kullanıldı ve genel geçmiş kalıcılığı

Önizleme ve dışa aktarım aynı canvas motorunu kullandığı için kareler birebir aynıdır. Video üretimi gerçek zamanlıdır ve cihazın desteklediği MP4/WebM kodlayıcısını seçer. Sekme üretim sırasında açık tutulmalıdır.

## Veri gizliliği

Projeler ve API anahtarları cihazdaki yerel depolamada tutulur. AI istekleri doğrudan seçilen sağlayıcıya gider. Service worker yalnızca aynı kaynaklı uygulama varlıklarını önbelleğe alır; çapraz kaynak API trafiğine müdahale etmez.

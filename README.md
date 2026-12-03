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

## GitHub Pages deployment

Proje `/cluepaper-mobile/` alt dizini için yapılandırılmıştır. `vite.config.ts` içindeki `base`, HTML varlıkları, PWA manifesti ve service worker kapsamı aynı alt dizini kullanır.

Repository’de **Settings → Pages → Build and deployment → Source** bölümünden **GitHub Actions** seçilmelidir. **Deploy from a branch** seçeneği kaynak TSX dosyalarını derlemeden yayınlar ve beyaz ekrana neden olur.

`.github/workflows/deploy.yml` iş akışı `main` dalına her push sırasında şunları yapar:

1. Bağımlılıkları `npm ci` ile kurar.
2. Testleri çalıştırır.
3. `npm run build` ile production paketini üretir.
4. Yalnızca derlenmiş `dist` klasörünü GitHub Pages’e gönderir.

Yayın adresi: `https://buraksungr.github.io/cluepaper-mobile/`

## Veri gizliliği

Projeler ve API anahtarları cihazdaki yerel depolamada tutulur. AI istekleri doğrudan seçilen sağlayıcıya gider. Service worker yalnızca aynı kaynaklı uygulama varlıklarını önbelleğe alır; çapraz kaynak API trafiğine müdahale etmez.

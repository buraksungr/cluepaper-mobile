import { useMemo, useRef, useState } from 'react';
import { ArrowRight, Bot, Check, ChevronRight, Download, FileSpreadsheet, Grid3X3, ListChecks, LoaderCircle, Minus, Plus, Settings2, Sparkles, Swords, Upload, X } from 'lucide-react';
import { makeProject, PROVIDER_META, sampleSeedsFor, TYPE_META } from '../data';
import { generateQuestions } from '../lib/ai';
import { downloadCsvTemplate, importQuestionFile } from '../lib/importer';
import { getQuestionStart } from '../lib/video';
import { useStudio } from '../store';
import type { CompetitionType, Difficulty, Project, ProviderId } from '../types';
import { PageHeader } from './UI';
import VideoCanvas from './VideoCanvas';

const defaults: Record<CompetitionType, { title: string; topic: string; count: number }> = {
  crossword: { title: 'Kültür Sanat', topic: 'Genel Kültür ve Sanat Ayrıntıları', count: 7 },
  quiz: { title: 'Kış Rekorları', topic: 'Kış ve İklim Rekorları', count: 5 },
  duel: { title: 'Nüfus Düellosu', topic: 'Türkiye Coğrafyası', count: 5 },
};
const icons = { crossword: Grid3X3, quiz: ListChecks, duel: Swords };

export default function CreateProject({ initialType = 'quiz', onCreated, onOpenSettings, notify }: {
  initialType?: CompetitionType;
  onCreated: (project: Project) => void;
  onOpenSettings: () => void;
  notify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const { state, addProject } = useStudio();
  const [type, setType] = useState<CompetitionType>(initialType);
  const [title, setTitle] = useState(defaults[initialType].title);
  const [topic, setTopic] = useState(defaults[initialType].topic);
  const [difficulty, setDifficulty] = useState<Difficulty>('Orta');
  const [count, setCount] = useState(defaults[initialType].count);
  const [handle, setHandle] = useState('@CluePaperTR');
  const [busy, setBusy] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const configured = state.settings.providerOrder.filter((provider) => {
    const config = state.settings.providers[provider];
    return config.apiKey && (provider !== 'cloudflare' || config.accountId);
  });
  const activeProvider = configured.includes(state.settings.activeProvider) ? state.settings.activeProvider : configured[0];

  const previewProject = useMemo(() => {
    const project = makeProject(type, title || defaults[type].title, topic || defaults[type].topic, difficulty, sampleSeedsFor(type).slice(0, 1), handle);
    project.id = 'create-preview';
    return project;
  }, [type, title, topic, difficulty, handle]);

  const chooseType = (next: CompetitionType) => {
    setType(next);
    setTitle(defaults[next].title);
    setTopic(defaults[next].topic);
    setCount(defaults[next].count);
  };

  const validateSetup = (): boolean => {
    if (!title.trim() || !topic.trim()) {
      notify('Yarışma başlığını ve konuyu doldurun.', 'error');
      return false;
    }
    return true;
  };

  const createFromSamples = () => {
    if (!validateSetup()) return;
    const project = makeProject(type, title.trim(), topic.trim(), difficulty, sampleSeedsFor(type).slice(0, count), handle.trim());
    addProject(project);
    notify('Örnek proje oluşturuldu. Soruları düzenleyebilirsin.', 'success');
    onCreated(project);
  };

  const createWithAI = async () => {
    if (!validateSetup()) return;
    if (!configured.length) {
      notify('AI üretimi için önce bir sağlayıcı anahtarı ekleyin. Dosyadan aktarım anahtar gerektirmez.', 'error');
      onOpenSettings();
      return;
    }
    setBusy(true);
    setGenerationStatus('Üretim hazırlanıyor…');
    const controller = new AbortController();
    abortRef.current = controller;
    const project = makeProject(type, title.trim(), topic.trim(), difficulty, [], handle.trim());
    try {
      const result = await generateQuestions({
        project,
        count,
        providerOrder: activeProvider ? [activeProvider, ...configured.filter((item) => item !== activeProvider)] : configured,
        providers: state.settings.providers,
        usedHistory: state.usedHistory,
        signal: controller.signal,
        onProvider: (provider: ProviderId, attempt) => setGenerationStatus(`${PROVIDER_META[provider].name} ile üretiliyor · ${attempt}. deneme`),
      });
      project.questions = result.questions;
      addProject(project);
      const note = result.questions.length < count ? ` ${count - result.questions.length} soru kalite kontrolünden geçemedi.` : '';
      notify(`${result.questions.length} soru üretildi.${note}`, 'success');
      onCreated(project);
    } catch (error) {
      if (!controller.signal.aborted) notify(error instanceof Error ? error.message : 'Sorular üretilemedi.', 'error');
    } finally {
      setBusy(false);
      setGenerationStatus('');
      abortRef.current = null;
    }
  };

  const importFile = async (file?: File) => {
    if (!file || !validateSetup()) return;
    setBusy(true);
    setGenerationStatus('Dosya okunuyor ve sorular denetleniyor…');
    try {
      const result = await importQuestionFile(file, type, difficulty, state.usedHistory.map((record) => ({ prompt: record.normalizedPrompt, answer: record.answer })));
      const project = makeProject(type, title.trim(), topic.trim(), difficulty, [], handle.trim());
      project.questions = result.questions;
      addProject(project);
      notify(`${result.questions.length} soru içe aktarıldı.${result.rejected ? ` ${result.rejected} satır alınmadı.` : ''}`, 'success');
      if (result.errors.length) console.info('İçe aktarma raporu:', result.errors);
      onCreated(project);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Dosya içe aktarılamadı.', 'error');
    } finally {
      setBusy(false);
      setGenerationStatus('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="create-page page-enter">
      <PageHeader title="Yeni yarışma" subtitle="Formatını seç, içeriğini oluştur, videoya dönüştür." action={<span className="step-badge">01 / 03</span>} />
      <div className="create-layout">
        <div className="create-form">
          <section className="form-section">
            <div className="form-section-title"><span>1</span><div><h2>Yarışma türü</h2><p>Video yerleşimi bu seçime göre kurulur.</p></div></div>
            <div className="type-selector">
              {(Object.keys(TYPE_META) as CompetitionType[]).map((item) => {
                const Icon = icons[item];
                return <button key={item} className={type === item ? 'selected' : ''} onClick={() => chooseType(item)}><Icon size={22} /><span>{TYPE_META[item].short}</span>{type === item && <Check size={15} className="type-check" />}</button>;
              })}
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title"><span>2</span><div><h2>Yarışma ayrıntıları</h2><p>Bu bilgiler kapak ve soru ekranlarında kullanılır.</p></div></div>
            <div className="field-grid">
              <label className="field"><span>Başlık</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={48} /></label>
              <label className="field"><span>Konu</span><input value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={90} /></label>
              <label className="field"><span>Sosyal medya kullanıcı adı</span><input value={handle} onChange={(event) => setHandle(event.target.value)} maxLength={32} /></label>
              <div className="field"><span>Zorluk</span><div className="segmented-control">{(['Kolay', 'Orta', 'Zor'] as Difficulty[]).map((item) => <button key={item} className={difficulty === item ? 'active' : ''} onClick={() => setDifficulty(item)}>{item}</button>)}</div></div>
              <div className="field"><span>Soru sayısı</span><div className="number-stepper"><button onClick={() => setCount((value) => Math.max(1, value - 1))} disabled={count <= 1} aria-label="Soru sayısını azalt"><Minus size={17} /></button><strong>{count}</strong><button onClick={() => setCount((value) => Math.min(10, value + 1))} disabled={count >= 10} aria-label="Soru sayısını artır"><Plus size={17} /></button></div></div>
            </div>
          </section>

          <section className="form-section source-section">
            <div className="form-section-title"><span>3</span><div><h2>İçerik kaynağı</h2><p>AI üret, kendi dosyanı aktar veya örnekle başla.</p></div></div>
            <button className="provider-summary" onClick={onOpenSettings}>
              <span className="provider-icon"><Bot size={20} /></span>
              <span><strong>{activeProvider ? PROVIDER_META[activeProvider].name : 'AI sağlayıcısı bağlanmadı'}</strong><small>{activeProvider ? `${state.settings.providers[activeProvider].model} · ${configured.length} sağlayıcı hazır` : 'Gemini, Groq, OpenRouter veya Cloudflare ekle'}</small></span>
              <Settings2 size={18} />
            </button>
            <button className="button button-primary generate-button" onClick={createWithAI} disabled={busy}><Sparkles size={18} /> AI ile {count} soru oluştur <ArrowRight size={18} /></button>
            <div className="source-divider"><span>veya</span></div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => importFile(event.target.files?.[0])} />
            <button className="button button-secondary" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={18} /> Excel / CSV’den aktar</button>
            <div className="source-links"><button onClick={() => downloadCsvTemplate(type)}><Download size={14} /> CSV şablonunu indir</button><button onClick={createFromSamples} disabled={busy}>Örnek içerikle başla <ChevronRight size={14} /></button></div>
          </section>
        </div>

        <aside className="create-preview-panel">
          <div className="preview-panel-heading"><span>CANLI ŞABLON</span><strong>9:16</strong></div>
          <VideoCanvas project={previewProject} time={getQuestionStart(previewProject, 0) + 1.2} width={360} />
          <div className="preview-panel-caption"><span className="status-dot" /><p>Seçtiğin formatın soru ekranı. Metinler videoda otomatik sığdırılır.</p></div>
        </aside>
      </div>

      {busy && <div className="generation-overlay" role="dialog" aria-modal="true" aria-label="İçerik hazırlanıyor"><div className="generation-card"><LoaderCircle className="spin" size={30} /><h2>İçerik hazırlanıyor</h2><p>{generationStatus}</p><small>Cevap sızıntısı ve tekrar kontrolleri otomatik uygulanır.</small>{abortRef.current && <button className="text-button danger-text" onClick={() => abortRef.current?.abort()}><X size={15} /> İptal et</button>}</div></div>}
    </div>
  );
}

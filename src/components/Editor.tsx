import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Bot, Check, ChevronDown, ChevronUp, FileUp, LoaderCircle, Pin, Plus, RefreshCw, Settings2, ShieldCheck, Trash2, X } from 'lucide-react';
import { makeQuestion, PROVIDER_META, TYPE_META } from '../data';
import { generateQuestions } from '../lib/ai';
import { importQuestionFile } from '../lib/importer';
import { normalizeAnswer, normalizeTurkish, validateQuestionShape } from '../lib/questionQuality';
import { useStudio } from '../store';
import type { Difficulty, Project, ProviderId, Question } from '../types';
import { Modal, PageHeader } from './UI';

function QuestionCard({ question, expanded, onToggle, onChange, onDelete }: {
  question: Question;
  expanded: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<Question>) => void;
  onDelete: () => void;
}) {
  const errors = validateQuestionShape(question);
  const setOption = (index: number, value: string) => {
    const options = [...question.options];
    const wasAnswer = normalizeAnswer(options[index]) === normalizeAnswer(question.answer);
    options[index] = value;
    onChange({ options, ...(wasAnswer ? { answer: value } : {}) });
  };
  return (
    <article className={`question-card ${expanded ? 'expanded' : ''} ${errors.length ? 'has-error' : ''}`}>
      <div className="question-card-head">
        <button className="question-summary" onClick={onToggle} aria-expanded={expanded}>
          <span className="question-number">{String(question.number).padStart(2, '0')}</span>
          <span className="question-summary-copy"><strong>{question.prompt || 'Yeni soru'}</strong><small>{question.answer ? `Cevap: ${question.answer}` : 'Cevap bekleniyor'} {question.direction && `· ${question.direction === 'across' ? 'Yatay' : 'Dikey'}`}</small></span>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        <div className="question-flags">
          <button className={`flag-button ${question.pinned ? 'pin-active' : ''}`} onClick={() => onChange({ pinned: !question.pinned })} aria-pressed={question.pinned} aria-label={question.pinned ? 'Sabitlemeyi kaldır' : 'Soruyu sabitle'} title={question.pinned ? 'Sabitlendi' : 'Sabitle'}><Pin size={17} fill={question.pinned ? 'currentColor' : 'none'} /></button>
          <button className={`used-button ${question.used ? 'used-active' : ''}`} onClick={() => onChange({ used: !question.used })} aria-pressed={question.used}>{question.used && <Check size={13} />} Kullanıldı</button>
        </div>
      </div>
      {errors.length > 0 && <div className="question-error"><AlertTriangle size={15} /><span>{errors[0]}</span></div>}
      {expanded && <div className="question-fields">
        <label className="field"><span>{question.type === 'crossword' ? 'Bulmaca ipucu / soru' : 'Soru metni'}</span><textarea rows={3} value={question.prompt} onChange={(event) => onChange({ prompt: event.target.value })} /></label>
        <div className="question-two-columns">
          <label className="field"><span>Doğru cevap</span><input value={question.answer} onChange={(event) => onChange({ answer: question.type === 'crossword' ? event.target.value.toLocaleUpperCase('tr-TR').replace(/\s/g, '') : event.target.value })} /></label>
          <label className="field"><span>Zorluk</span><select value={question.difficulty} onChange={(event) => onChange({ difficulty: event.target.value as Difficulty })}><option>Kolay</option><option>Orta</option><option>Zor</option></select></label>
        </div>
        {question.type === 'crossword' && <label className="field"><span>Yön</span><select value={question.direction} onChange={(event) => onChange({ direction: event.target.value as 'across' | 'down', row: undefined, col: undefined })}><option value="across">Yatay</option><option value="down">Dikey</option></select></label>}
        {(question.type === 'quiz' || question.type === 'duel') && <div className="field"><span>Seçenekler · doğru olanı işaretle</span><div className="option-editor-list">{question.options.map((option, index) => {
          const correct = normalizeAnswer(option) === normalizeAnswer(question.answer) && option.trim();
          return <div className={`option-editor ${correct ? 'correct' : ''}`} key={index}><button onClick={() => onChange({ answer: option })} aria-label={`${String.fromCharCode(65 + index)} seçeneğini doğru yap`}><span>{correct ? <Check size={14} /> : String.fromCharCode(65 + index)}</span></button><input value={option} onChange={(event) => setOption(index, event.target.value)} aria-label={`${String.fromCharCode(65 + index)} seçeneği`} /></div>;
        })}</div></div>}
        <label className="field"><span>İpucu <small>cevabı içermemeli</small></span><textarea rows={2} value={question.hint} onChange={(event) => onChange({ hint: event.target.value })} /></label>
        <label className="field"><span>Kısa açıklama <small>isteğe bağlı</small></span><textarea rows={2} value={question.explanation} onChange={(event) => onChange({ explanation: event.target.value })} /></label>
        <div className="question-card-footer"><span><ShieldCheck size={14} /> {errors.length ? `${errors.length} kalite sorunu` : 'Kalite kontrolünden geçti'}</span><button className="text-button danger-text" onClick={onDelete}><Trash2 size={15} /> Soruyu sil</button></div>
      </div>}
    </article>
  );
}

export default function Editor({ project, onBack, onPreview, onDeleted, onOpenSettings, notify }: {
  project: Project;
  onBack: () => void;
  onPreview: () => void;
  onDeleted: () => void;
  onOpenSettings: () => void;
  notify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const { state, patchProject, deleteProject, updateQuestion, deleteQuestion, setProjectQuestions } = useStudio();
  const [expandedId, setExpandedId] = useState<string | null>(project.questions[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [importReport, setImportReport] = useState<string[]>([]);
  const [metaOpen, setMetaOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const allErrors = useMemo(() => project.questions.flatMap((question) => validateQuestionShape(question)), [project.questions]);
  const configured = state.settings.providerOrder.filter((provider) => state.settings.providers[provider].apiKey && (provider !== 'cloudflare' || state.settings.providers[provider].accountId));

  const regenerate = async () => {
    const replaceCount = project.questions.filter((question) => !question.pinned).length;
    if (!replaceCount) { notify('Bütün sorular sabitlenmiş. Yeniden üretmek için en az bir sorunun sabitlemesini kaldırın.', 'error'); return; }
    if (!configured.length) { notify('Yeniden üretim için bir AI sağlayıcısı bağlayın.', 'error'); onOpenSettings(); return; }
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await generateQuestions({
        project,
        count: replaceCount,
        providerOrder: configured,
        providers: state.settings.providers,
        usedHistory: state.usedHistory,
        signal: controller.signal,
        onProvider: (provider: ProviderId, attempt) => setStatus(`${PROVIDER_META[provider].name} · ${attempt}. deneme`),
      });
      const replacements = [...result.questions];
      const merged = project.questions.map((question) => {
        if (question.pinned) return question;
        const replacement = replacements.shift();
        return replacement ? { ...replacement, id: question.id } : question;
      });
      setProjectQuestions(project.id, merged);
      notify(`${result.questions.length ? 'Sabitlenmemiş sorular yenilendi.' : 'Yeni sorular eklendi.'}${result.rejected ? ` ${result.rejected} içerik kalite kontrolünde elendi.` : ''}`, 'success');
    } catch (error) {
      if (!controller.signal.aborted) notify(error instanceof Error ? error.message : 'Yeniden üretim başarısız.', 'error');
    } finally {
      setBusy(false); setStatus(''); abortRef.current = null;
    }
  };

  const addManual = () => {
    const question = makeQuestion(project.type, {
      prompt: '', answer: '', options: project.type === 'quiz' ? ['', '', '', ''] : project.type === 'duel' ? ['', ''] : [],
      direction: project.questions.length % 2 ? 'down' : 'across',
    }, project.questions.length + 1, project.difficulty);
    setProjectQuestions(project.id, [...project.questions, question]);
    setExpandedId(question.id);
    window.setTimeout(() => document.getElementById(`question-${question.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    setBusy(true); setStatus('Excel / CSV satırları okunuyor…');
    try {
      const existing = [
        ...project.questions,
        ...state.usedHistory.map((record) => ({ prompt: record.normalizedPrompt, answer: record.answer, id: record.fingerprint })),
      ];
      const result = await importQuestionFile(file, project.type, project.difficulty, existing);
      setProjectQuestions(project.id, [...project.questions, ...result.questions]);
      setImportReport(result.errors);
      notify(`${result.questions.length} soru editöre eklendi.${result.rejected ? ` ${result.rejected} satır alınmadı.` : ''}`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Dosya içe aktarılamadı.', 'error');
    } finally {
      setBusy(false); setStatus(''); if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="editor-page page-enter">
      <PageHeader title={project.title} subtitle={`${TYPE_META[project.type].name} · ${project.topic}`} onBack={onBack} action={<span className="step-badge">02 / 03</span>} />
      <div className="editor-toolbar">
        <div className={`quality-status ${allErrors.length ? 'quality-error' : ''}`}>{allErrors.length ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}<span>{allErrors.length ? `${allErrors.length} sorun çözülmeli` : 'Sorular üretime hazır'}</span></div>
        <button className="icon-button bordered" onClick={() => setMetaOpen(true)} aria-label="Yarışma bilgilerini düzenle"><Settings2 size={18} /></button>
      </div>
      <div className="editor-actions">
        <button className="button button-secondary" onClick={regenerate} disabled={busy}><RefreshCw size={17} /> Sabitlenmemişleri yeniden üret</button>
        <button className="button button-secondary icon-only-mobile" onClick={() => fileRef.current?.click()} disabled={busy}><FileUp size={17} /> Dosya aktar</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => importFile(event.target.files?.[0])} />
      </div>
      <div className="editor-note"><Pin size={14} /><span>Sabitlenen sorular yeniden üretimde korunur. Kullanıldı işareti bundan bağımsızdır ve kalıcı geçmişe yazılır.</span></div>
      {importReport.length > 0 && <div className="import-report"><AlertTriangle size={17} /><div><strong>İçe aktarma raporu</strong>{importReport.slice(0, 3).map((error) => <p key={error}>{error}</p>)}</div><button onClick={() => setImportReport([])} aria-label="Raporu kapat"><X size={16} /></button></div>}

      <div className="question-list">
        {project.questions.map((question) => <div id={`question-${question.id}`} key={question.id}><QuestionCard question={question} expanded={expandedId === question.id} onToggle={() => setExpandedId(expandedId === question.id ? null : question.id)} onChange={(patch) => updateQuestion(project.id, question.id, patch)} onDelete={() => deleteQuestion(project.id, question.id)} /></div>)}
      </div>
      {!project.questions.length && <div className="empty-state"><Bot size={28} /><h2>Henüz soru yok</h2><p>AI ile üretin, dosyadan aktarın veya ilk soruyu elle ekleyin.</p></div>}
      <button className="add-question-button" onClick={addManual}><Plus size={18} /> Soru ekle</button>
      <div className="editor-bottom-spacer" />
      <div className="sticky-cta"><div><strong>{project.questions.length} soru</strong><span>{allErrors.length ? 'Önce işaretli alanları düzelt' : 'Otomatik kaydedildi'}</span></div><button className="button button-primary" disabled={!project.questions.length || allErrors.length > 0} onClick={onPreview}>Önizlemeye geç <ArrowRight size={18} /></button></div>

      {metaOpen && <Modal title="Yarışma bilgileri" onClose={() => setMetaOpen(false)}><div className="sheet-form"><label className="field"><span>Başlık</span><input value={project.title} onChange={(event) => patchProject(project.id, { title: event.target.value })} /></label><label className="field"><span>Konu</span><input value={project.topic} onChange={(event) => patchProject(project.id, { topic: event.target.value })} /></label><label className="field"><span>Kullanıcı adı</span><input value={project.handle} onChange={(event) => patchProject(project.id, { handle: event.target.value })} /></label><label className="field"><span>Varsayılan zorluk</span><select value={project.difficulty} onChange={(event) => patchProject(project.id, { difficulty: event.target.value as Difficulty })}><option>Kolay</option><option>Orta</option><option>Zor</option></select></label><button className="button button-primary" onClick={() => setMetaOpen(false)}>Bitti</button><button className="text-button danger-text delete-project" onClick={() => { if (window.confirm('Bu proje silinsin mi? Kullanıldı geçmişi korunur.')) { deleteProject(project.id); onDeleted(); } }}><Trash2 size={16} /> Projeyi sil</button></div></Modal>}
      {busy && <div className="generation-overlay"><div className="generation-card"><LoaderCircle className="spin" size={30} /><h2>Sorular işleniyor</h2><p>{status || 'Kalite kontrolleri uygulanıyor…'}</p><small>Sabitlenen içerikler değiştirilmez.</small>{abortRef.current && <button className="text-button danger-text" onClick={() => abortRef.current?.abort()}>İptal et</button>}</div></div>}
    </div>
  );
}

import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bot, Check, ChevronDown, ChevronUp, Database, Download, Eye, EyeOff, KeyRound, LoaderCircle, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { DEFAULT_SETTINGS, PROVIDER_META } from '../data';
import { testProvider as runProviderTest } from '../lib/ai';
import { downloadBlob } from '../lib/video';
import { useStudio } from '../store';
import type { AppSettings, ProviderConfig, ProviderId, StudioState } from '../types';
import { PageHeader } from './UI';

const providerIds = Object.keys(PROVIDER_META) as ProviderId[];

export default function Settings({ notify }: { notify: (message: string, tone?: 'default' | 'success' | 'error') => void }) {
  const { state, updateSettings, clearUsedHistory, resetStudio, importStudio } = useStudio();
  const [openProvider, setOpenProvider] = useState<ProviderId | null>(state.settings.activeProvider);
  const [showKeys, setShowKeys] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [testing, setTesting] = useState<ProviderId | null>(null);
  const [testResults, setTestResults] = useState<Partial<Record<ProviderId, { ok: boolean; message: string }>>>({});
  const backupRef = useRef<HTMLInputElement>(null);

  const updateProvider = (id: ProviderId, patch: Partial<ProviderConfig>) => {
    updateSettings({ providers: { ...state.settings.providers, [id]: { ...state.settings.providers[id], ...patch } } });
    setTestResults((current) => ({ ...current, [id]: undefined }));
  };

  const moveProvider = (id: ProviderId, direction: number) => {
    const order = [...state.settings.providerOrder];
    const index = order.indexOf(id);
    const next = index + direction;
    if (next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    updateSettings({ providerOrder: order });
  };

  const testConnection = async (id: ProviderId) => {
    setTesting(id);
    setTestResults((current) => ({ ...current, [id]: undefined }));
    try {
      const message = await runProviderTest(id, state.settings.providers[id]);
      setTestResults((current) => ({ ...current, [id]: { ok: true, message } }));
    } catch (error) {
      setTestResults((current) => ({ ...current, [id]: { ok: false, message: error instanceof Error ? error.message : 'Bağlantı kurulamadı.' } }));
    } finally { setTesting(null); }
  };

  const exportBackup = () => {
    downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), `paper-reel-yedek-${new Date().toISOString().slice(0, 10)}.json`);
    notify('Çalışma alanı yedeği indirildi.', 'success');
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as StudioState;
      if (!Array.isArray(parsed.projects) || !parsed.settings || !Array.isArray(parsed.usedHistory)) throw new Error('Yedek dosyasının yapısı geçerli değil.');
      const mergedSettings: AppSettings = {
        ...structuredClone(DEFAULT_SETTINGS),
        ...parsed.settings,
        providers: Object.fromEntries(providerIds.map((id) => [id, { ...DEFAULT_SETTINGS.providers[id], ...(parsed.settings.providers?.[id] ?? {}) }])) as AppSettings['providers'],
      };
      importStudio({ ...parsed, settings: mergedSettings });
      notify('Yedek geri yüklendi.', 'success');
    } catch (error) { notify(error instanceof Error ? error.message : 'Yedek okunamadı.', 'error'); }
    finally { if (backupRef.current) backupRef.current.value = ''; }
  };

  const storageSize = new Blob([JSON.stringify(state)]).size;

  return (
    <div className="settings-page page-enter">
      <PageHeader title="Ayarlar" subtitle="AI sağlayıcıları, video çıktısı ve yerel veriler." />
      <section className="settings-section">
        <div className="settings-section-heading"><span><Bot size={19} /></span><div><h2>Yapay zekâ sağlayıcıları</h2><p>Bir sağlayıcı başarısız olursa sıradaki anahtar denenir.</p></div></div>
        <div className="provider-list">
          {state.settings.providerOrder.map((id, index) => {
            const config = state.settings.providers[id];
            const configured = Boolean(config.apiKey && (id !== 'cloudflare' || config.accountId));
            const open = openProvider === id;
            const result = testResults[id];
            return <article className={`provider-card ${open ? 'open' : ''}`} key={id}>
              <div className="provider-card-head">
                <button className={`provider-radio ${state.settings.activeProvider === id ? 'selected' : ''}`} onClick={() => updateSettings({ activeProvider: id })} aria-label={`${PROVIDER_META[id].name} sağlayıcısını varsayılan yap`}>{state.settings.activeProvider === id && <span />}</button>
                <button className="provider-title" onClick={() => setOpenProvider(open ? null : id)}><span><strong>{PROVIDER_META[id].name}</strong><small>{configured ? config.model : 'Anahtar eklenmedi'}</small></span><span className={`provider-status ${configured ? 'configured' : ''}`}>{configured ? 'Hazır' : 'Kurulum'}</span>{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button>
              </div>
              {open && <div className="provider-fields">
                <p>{PROVIDER_META[id].note}</p>
                <label className="field"><span>{PROVIDER_META[id].keyLabel}</span><div className="secret-input"><KeyRound size={16} /><input type={showKeys[id] ? 'text' : 'password'} value={config.apiKey} onChange={(event) => updateProvider(id, { apiKey: event.target.value })} autoComplete="off" spellCheck={false} /><button onClick={() => setShowKeys((current) => ({ ...current, [id]: !current[id] }))} aria-label={showKeys[id] ? 'Anahtarı gizle' : 'Anahtarı göster'}>{showKeys[id] ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
                {id === 'cloudflare' && <label className="field"><span>Account ID</span><input value={config.accountId ?? ''} onChange={(event) => updateProvider(id, { accountId: event.target.value })} autoComplete="off" /></label>}
                <label className="field"><span>Model</span><input value={config.model} onChange={(event) => updateProvider(id, { model: event.target.value })} autoComplete="off" spellCheck={false} /></label>
                <div className="provider-test-row"><button className="button button-secondary" onClick={() => testConnection(id)} disabled={testing !== null}>{testing === id ? <LoaderCircle size={16} className="spin" /> : <Bot size={16} />} Bağlantıyı sına</button><div className="provider-order"><span>Öncelik {index + 1}</span><button disabled={index === 0} onClick={() => moveProvider(id, -1)} aria-label="Önceliği yükselt"><ArrowUp size={15} /></button><button disabled={index === state.settings.providerOrder.length - 1} onClick={() => moveProvider(id, 1)} aria-label="Önceliği düşür"><ArrowDown size={15} /></button></div></div>
                {result && <div className={`connection-result ${result.ok ? 'ok' : 'failed'}`}>{result.ok ? <Check size={15} /> : <ShieldCheck size={15} />}<span>{result.message}</span></div>}
              </div>}
            </article>;
          })}
        </div>
        <div className="security-note"><ShieldCheck size={17} /><p><strong>Anahtarların bu cihazda saklanır.</strong> Sağlayıcı istekleri doğrudan tarayıcından ilgili API’ye gider. Paylaşılan cihazlarda anahtar bırakmaman önerilir.</p></div>
      </section>

      <section className="settings-section compact-settings">
        <div className="settings-section-heading"><span><Download size={19} /></span><div><h2>Video çıktısı</h2><p>Çözünürlük her zaman 1080 × 1920.</p></div></div>
        <div className="setting-row"><span><strong>Kare hızı</strong><small>Yüksek değer daha akıcı, daha büyük dosya</small></span><div className="segmented-control small">{([24, 30] as const).map((fps) => <button className={state.settings.exportFps === fps ? 'active' : ''} key={fps} onClick={() => updateSettings({ exportFps: fps })}>{fps} fps</button>)}</div></div>
        <div className="setting-row"><span><strong>Cevap sızıntısı koruması</strong><small>Türkçe normalizasyon, varyant ve tekrar kontrolü</small></span><span className="always-on"><Check size={13} /> Her zaman açık</span></div>
      </section>

      <section className="settings-section compact-settings">
        <div className="settings-section-heading"><span><Database size={19} /></span><div><h2>Yerel veriler</h2><p>{(storageSize / 1024).toFixed(1)} KB · {state.projects.length} proje · {state.usedHistory.length} kalıcı kullanım kaydı</p></div></div>
        <div className="data-actions"><button className="button button-secondary" onClick={exportBackup}><Download size={16} /> Yedeği dışa aktar</button><button className="button button-secondary" onClick={() => backupRef.current?.click()}><Upload size={16} /> Yedeği geri yükle</button><input ref={backupRef} hidden type="file" accept=".json,application/json" onChange={(event) => importBackup(event.target.files?.[0])} /></div>
        <button className="settings-danger-row" onClick={() => { if (window.confirm('Bütün kullanıldı işaretleri ve genel tekrar geçmişi temizlensin mi?')) { clearUsedHistory(); notify('Kullanıldı geçmişi temizlendi.', 'success'); } }}><Trash2 size={17} /><span><strong>Kullanıldı geçmişini temizle</strong><small>Projeler ve sorular silinmez</small></span></button>
        <button className="settings-danger-row" onClick={() => { if (window.confirm('Bütün projeler, anahtarlar ve ayarlar silinerek örnek çalışma alanına dönülsün mü?')) { resetStudio(); notify('Çalışma alanı sıfırlandı.', 'success'); } }}><RotateCcw size={17} /><span><strong>Çalışma alanını sıfırla</strong><small>Önce yedek alman önerilir</small></span></button>
      </section>
      <footer className="settings-footer"><span className="brand-mark small"><i /><i /><i /></span><span>Paper Reel Studio Mobile · Sürüm 1.0</span></footer>
    </div>
  );
}

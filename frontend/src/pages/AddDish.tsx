import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AiLoadingPanel } from '../AiLoadingPanel';
import { api, friendlyError } from '../api';
import { useOnlineStatus } from '../useOnlineStatus';
import type { DraftIngredient } from '../types';

function fallbackListTitle(note: string): string {
  const lines = note
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length <= 1) return note.trim();
  return '購物清單';
}

const DISH_EMOJIS = ['🛒', '🍜', '🍝', '🍛', '🍲', '🥗', '🍣', '🍕', '🌮', '🥘', '🎉', '🥤', '🎈', '🔥', '🧺', '🎂'];
const ING_EMOJIS = ['🛒', '🥚', '🧅', '🧄', '🥕', '🥦', '🍅', '🧀', '🥛', '🥩', '🍗', '🐟', '🦐', '🍚', '🥤', '🍽️', '🧻', '🧊', '🎈', '🗑️'];

export function AddDishPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [name, setName] = useState('');
  const [listTitle, setListTitle] = useState('');
  const [icon, setIcon] = useState('🛒');
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([]);
  const [manualName, setManualName] = useState('');
  const [manualIcon, setManualIcon] = useState('🛒');
  const [busy, setBusy] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aiWorking = genBusy || (busy && ingredients.length === 0);

  const generate = async () => {
    if (!id || !name.trim()) return;
    if (!online) {
      setError('You’re offline. Try again when connected.');
      return;
    }
    setGenBusy(true);
    setError(null);
    try {
      const { draft } = await api.generateDish(id, name.trim());
      if (draft.title) setListTitle(draft.title);
      if (draft.icon) setIcon(draft.icon);
      setIngredients(draft.ingredients);
    } catch (err) {
      setError(friendlyError(err, 'Could not generate shopping list'));
    } finally {
      setGenBusy(false);
    }
  };

  const save = async () => {
    if (!id || !name.trim()) return;
    if (!online) {
      setError('You’re offline. Try again when connected.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.addDish(id, {
        name: (listTitle || fallbackListTitle(name)).trim(),
        icon,
        ingredients,
      });
      navigate(`/trip/${id}`, { replace: true });
    } catch (err) {
      setError(friendlyError(err, 'Could not save list'));
    } finally {
      setBusy(false);
    }
  };

  const addManual = () => {
    const n = manualName.trim();
    if (!n) return;
    setIngredients((prev) => [...prev, { name: n, icon: manualIcon }]);
    setManualName('');
  };

  return (
    <div className="app-shell">
      {aiWorking && (
        <div className="ai-loading-overlay">
          <AiLoadingPanel
            title={genBusy ? 'AI 產生緊購物清單' : 'AI 寫緊購物清單並儲存'}
            detail="通常要幾秒；網絡唔穩會自動再試，請唔好關閉頁面～"
          />
        </div>
      )}

      <div className="topbar">
        <button className="icon-btn" disabled={aiWorking} onClick={() => navigate(-1)}>
          ←
        </button>
        <span style={{ fontSize: '1.6rem' }}>{icon}</span>
        <button
          className="icon-btn"
          disabled={genBusy || busy || !name.trim() || !online}
          onClick={() => void generate()}
          title="generate"
        >
          {genBusy ? '⏳' : '✨'}
        </button>
      </div>

      <textarea
        className="field note-field"
        placeholder={'dish / party / cups\n或貼上 WhatsApp 筆記'}
        value={name}
        disabled={aiWorking}
        maxLength={800}
        rows={6}
        onChange={(e) => {
          setName(e.target.value);
          setListTitle('');
        }}
      />

      <div className="emoji-grid">
        {DISH_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            className={`emoji-pick ${icon === e ? 'active' : ''}`}
            disabled={aiWorking}
            onClick={() => setIcon(e)}
          >
            {e}
          </button>
        ))}
      </div>

      <div className="draft-grid">
        {ingredients.map((ing, idx) => (
          <button
            key={`${ing.name}-${idx}`}
            type="button"
            className="draft-chip"
            disabled={aiWorking}
            onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
          >
            <span>{ing.icon}</span>
            <span>{ing.name}</span>
            <span className="x">✕</span>
          </button>
        ))}
      </div>

      {listTitle && !aiWorking && (
        <p className="muted" style={{ textAlign: 'center', fontSize: '0.9rem' }}>
          清單名：{listTitle}
        </p>
      )}

      {ingredients.length === 0 && name.trim() && !aiWorking && (
        <p className="muted" style={{ textAlign: 'center', fontSize: '0.9rem' }}>
          按 ✅ 會用 AI 自動拆筆記同寫購物清單
        </p>
      )}

      <div className="row">
        <button
          type="button"
          className="emoji-pick"
          style={{ width: 52, flex: '0 0 auto' }}
          disabled={aiWorking}
          onClick={() => {
            const i = ING_EMOJIS.indexOf(manualIcon);
            setManualIcon(ING_EMOJIS[(i + 1) % ING_EMOJIS.length]);
          }}
        >
          {manualIcon}
        </button>
        <input
          className="field"
          placeholder="+"
          value={manualName}
          disabled={aiWorking}
          onChange={(e) => setManualName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addManual();
          }}
        />
        <button className="icon-btn" type="button" disabled={aiWorking} onClick={addManual}>
          ＋
        </button>
      </div>

      <button
        className="action-btn primary wide"
        disabled={busy || genBusy || !name.trim() || !online}
        onClick={() => void save()}
      >
        {aiWorking ? '✨' : '✅'}
      </button>

      {error && (
        <div className="error-bar">
          <p className="error">{error}</p>
          <button
            type="button"
            className="text-btn"
            disabled={!online || busy || genBusy}
            onClick={() => void (ingredients.length ? save() : generate())}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

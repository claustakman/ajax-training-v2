/**
 * SectionList — sektioner og øvelser i trænings-editoren.
 * Session 3 — fuldt implementeret.
 */

import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/api';
import type { Section, SectionExercise, SectionType, StationBlock, Exercise, Training } from '../lib/types';
import { ExerciseEditor } from '../pages/Catalog';
import type { Exercise as CatalogExercise } from '../pages/Catalog';
import TagInput from './ui/TagInput';
import StationBlockModal from './StationBlockModal';

// ─── Hjælpefunktioner ────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8787';

function exerciseImageUrl(ex: Exercise): string | null {
  if (!ex.image_r2_key) return null;
  return `${BASE_URL}/api/exercises/${encodeURIComponent(ex.id)}/image?key=${encodeURIComponent(ex.image_r2_key)}`;
}

function uid() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function hexToRgb(hex: string): string {
  const h = (hex ?? '#888').replace('#', '').padEnd(6, '0');
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return `${r},${g},${b}`;
}


// ─── normalizeBlocks ─────────────────────────────────────────────────────────
// Rydder op i blocks-recordet: fjerner block-ids der ikke længere bruges af
// nogen øvelse, og sikrer at blocks altid er et objekt (aldrig undefined
// efter en blok er tilføjet).
function normalizeBlocks(section: Section): Section {
  const blocks = section.blocks ?? {};
  const usedIds = new Set(section.exercises.map(e => e.block).filter(Boolean));
  const cleaned: Record<string, StationBlock> = {};
  for (const [id, blk] of Object.entries(blocks)) {
    if (usedIds.has(id)) cleaned[id] = blk;
  }
  return { ...section, blocks: Object.keys(cleaned).length > 0 ? cleaned : undefined };
}

// ─── Fælles styles ───────────────────────────────────────────────────────────

const inputSm: React.CSSProperties = {
  background: 'var(--bg-input)', border: '1px solid var(--border2)',
  borderRadius: 6, padding: '5px 8px', fontSize: 16, color: 'var(--text)',
  width: '100%', boxSizing: 'border-box', minHeight: 34,
};

const btnGhost: React.CSSProperties = {
  background: 'none', border: '1px solid var(--border2)',
  borderRadius: 7, padding: '8px 16px', fontSize: 13,
  cursor: 'pointer', color: 'var(--text2)',
};

// ─── DurationBar ─────────────────────────────────────────────────────────────

function DurationBar({ sections, training }: {
  sections: Section[];
  training: Pick<Training, 'start_time' | 'end_time'>;
}) {
  if (!training.start_time || !training.end_time) return null;
  const [sh, sm] = training.start_time.split(':').map(Number);
  const [eh, em] = training.end_time.split(':').map(Number);
  const totalAvail = (eh * 60 + em) - (sh * 60 + sm);
  if (totalAvail <= 0) return null;

  const planned = sections.reduce((sum, s) => sum + s.mins, 0);
  const over = planned > totalAvail;
  const nearFull = planned / totalAvail > 0.9;
  const planColor = over ? 'var(--red)' : nearFull ? 'var(--yellow)' : 'var(--green)';

  return (
    <div style={{
      background: 'var(--bg-input)', borderRadius: 8, padding: '6px 12px',
      margin: '8px 16px 0', fontSize: 13, color: 'var(--text2)',
      display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
    }}>
      <span>Varighed: <strong>{totalAvail} min</strong></span>
      <span>·</span>
      <span>Planlagt: <strong style={{ color: planColor }}>{planned} min</strong></span>
      {over && <span style={{ color: 'var(--red)', fontWeight: 600 }}>⚠ {planned - totalAvail} min over</span>}
    </div>
  );
}

// ─── ExerciseDetailModal ──────────────────────────────────────────────────────

function ExerciseDetailModal({ ex, canEdit, onUpdated, onClose }: {
  ex: Exercise;
  canEdit?: boolean;
  onUpdated?: (updated: Exercise) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState(ex);

  if (editing) {
    return (
      <ExerciseEditor
        ex={current as CatalogExercise}
        isNew={false}
        zIndex={500}
        onSaved={saved => {
          const updated = saved as unknown as Exercise;
          setCurrent(updated);
          onUpdated?.(updated);
          setEditing(false);
        }}
        onDeleted={onClose}
        onClose={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', inset: 0, zIndex: 500,
      background: 'rgba(0,0,0,0.45)',
    }} onClick={onClose}>
      <div className="modal-sheet" style={{
        background: 'var(--bg-card)', borderRadius: 16, padding: 24,
        width: '100%', maxWidth: 500, maxHeight: '85vh', overflowY: 'auto',
        boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
      }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 24, fontWeight: 700, flex: 1, paddingRight: 12 }}>
            {current.name}
          </h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
            {canEdit && (
              <button onClick={() => setEditing(true)} style={{
                background: 'var(--bg-input)', border: '1px solid var(--border2)',
                borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer',
                color: 'var(--text2)', fontWeight: 500,
              }}>✏️ Rediger</button>
            )}
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 24, color: 'var(--text2)' }}>×</button>
          </div>
        </div>

        {exerciseImageUrl(current) && (
          <img
            src={exerciseImageUrl(current)!} alt={current.name}
            style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 8, marginBottom: 14 }}
          />
        )}

        {/* Tags */}
        {current.tags?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {current.tags.map(t => (
              <span key={t} style={{
                fontSize: 12, background: 'var(--bg-input)', border: '1px solid var(--border)',
                borderRadius: 20, padding: '2px 9px', color: 'var(--text2)',
              }}>{t}</span>
            ))}
          </div>
        )}

        {/* Metadata */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14, fontSize: 13, color: 'var(--text2)' }}>
          {current.default_mins && <span>⏱ {current.default_mins} min</span>}
          {current.stars > 0 && <span style={{ color: '#f59e0b' }}>{'★'.repeat(current.stars)}</span>}
          {current.age_groups?.length > 0 && <span>👤 {current.age_groups.join(', ')}</span>}
        </div>

        {current.description && (
          <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text)', margin: '0 0 12px', whiteSpace: 'pre-wrap' }}>
            {current.description}
          </p>
        )}
        {current.variants && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 4 }}>Varianter</div>
            <p style={{ fontSize: 14, color: 'var(--text)', margin: 0, whiteSpace: 'pre-wrap' }}>{current.variants}</p>
          </div>
        )}
        {current.link && (
          <a href={current.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: 'var(--accent)' }}>
            🔗 Se link
          </a>
        )}
      </div>
    </div>
  );
}

// ─── AddSectionModal ─────────────────────────────────────────────────────────

function AddSectionModal({ sectionTypes, onAdd, onClose }: {
  sectionTypes: SectionType[];
  onAdd: (type: SectionType) => void;
  onClose: () => void;
}) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        background: 'var(--bg-card)', borderBottom: '1px solid var(--border)',
        padding: '12px 16px', flexShrink: 0,
        paddingTop: 'calc(12px + env(safe-area-inset-top))',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 22 }}>Tilføj sektion</h2>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28, color: 'var(--text2)', padding: '4px 8px', lineHeight: 1, minHeight: 44, display: 'flex', alignItems: 'center' }}>×</button>
      </div>
      {/* Grid */}
      <div style={{ overflowY: 'auto', flex: 1, padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {sectionTypes.map(st => (
            <button
              key={st.id}
              onClick={() => { onAdd(st); onClose(); }}
              style={{
                borderLeft: `4px solid ${st.color}`,
                background: 'var(--bg-card)', border: `1px solid var(--border)`,
                borderRadius: 8, padding: '16px 14px', cursor: 'pointer',
                textAlign: 'left', transition: 'background 0.12s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = `rgba(${hexToRgb(st.color)},0.09)`)}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-card)')}
            >
              <span style={{
                fontFamily: 'var(--font-heading)', fontSize: 16, fontWeight: 700,
                color: st.color, display: 'block',
              }}>{st.label}</span>
              {st.required === 1 && <span style={{ fontSize: 11, color: 'var(--text3)' }}>Krævet</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── FreeExerciseModal ────────────────────────────────────────────────────────

function FreeExerciseModal({ initialName = '', onAddFree, onAddCatalog, onClose }: {
  initialName?: string;
  onAddFree: (name: string) => void;
  onAddCatalog: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [showCatalogEditor, setShowCatalogEditor] = useState(false);

  // Blank øvelse til katalogeditor
  const blankExercise: CatalogExercise = {
    id: '', name: name.trim(), description: '', catalog: 'hal',
    tags: [], age_groups: [], stars: 0,
    variants: null, link: null, default_mins: null,
    image_r2_key: null, created_by: null, created_by_email: null, created_at: null,
  };

  if (showCatalogEditor) {
    return (
      <ExerciseEditor
        ex={{ ...blankExercise, name: name.trim() }}
        isNew
        zIndex={600}
        onSaved={(saved) => {
          // Konvertér CatalogExercise → SectionList Exercise og tilføj til sektion
          onAddCatalog({
            id: saved.id,
            name: saved.name,
            description: saved.description ?? undefined,
            catalog: saved.catalog as 'hal' | 'fys',
            tags: saved.tags,
            age_groups: saved.age_groups,
            stars: saved.stars,
            variants: saved.variants ?? undefined,
            link: saved.link ?? undefined,
            default_mins: saved.default_mins ?? undefined,
            image_url: undefined,
            image_r2_key: saved.image_r2_key ?? undefined,
            created_at: saved.created_at ?? '',
            updated_at: '',
          });
          onClose();
        }}
        onDeleted={() => onClose()}
        onClose={() => setShowCatalogEditor(false)}
      />
    );
  }

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', inset: 0, zIndex: 500,
      background: 'rgba(0,0,0,0.45)',
    }} onClick={onClose}>
      <div className="modal-sheet" style={{
        background: 'var(--bg-card)', borderRadius: 16, padding: 24,
        width: '100%', maxWidth: 380, maxHeight: '80vh', overflowY: 'auto',
        boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
      }} onClick={e => e.stopPropagation()}>
        <h2 style={{ margin: '0 0 16px', fontFamily: 'var(--font-heading)', fontSize: 20, textTransform: 'uppercase' }}>
          Tilføj øvelse
        </h2>
        <input
          autoFocus
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && name.trim()) { onAddFree(name.trim()); onClose(); } }}
          placeholder="Navn på øvelse…"
          style={{ ...inputSm, fontSize: 15, marginBottom: 14, minHeight: 42 }}
        />
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onClose} style={{ ...btnGhost, whiteSpace: 'nowrap' }}>Annuller</button>
          <button
            onClick={() => { if (name.trim()) { onAddFree(name.trim()); onClose(); } }}
            disabled={!name.trim()}
            style={{
              flex: 1, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border2)',
              borderRadius: 8, padding: '12px 16px', fontSize: 13, cursor: name.trim() ? 'pointer' : 'not-allowed',
              opacity: name.trim() ? 1 : 0.4, whiteSpace: 'nowrap',
            }}
          >Opret fritekst</button>
          <button
            onClick={() => { if (name.trim()) setShowCatalogEditor(true); }}
            disabled={!name.trim()}
            style={{
              flex: 1, background: 'var(--accent)', color: '#fff', border: 'none',
              borderRadius: 8, padding: '12px 16px', fontSize: 13, fontWeight: 600,
              cursor: name.trim() ? 'pointer' : 'not-allowed',
              opacity: name.trim() ? 1 : 0.4, whiteSpace: 'nowrap',
            }}
          >Opret i katalog</button>
        </div>
      </div>
    </div>
  );
}

// ─── ExercisePicker ──────────────────────────────────────────────────────────

function ExercisePicker({ sectionType, exercises, alreadyAdded, onPick, onClose }: {
  sectionType: SectionType;
  exercises: Exercise[];
  alreadyAdded: string[];
  onPick: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [showFree, setShowFree] = useState(false);
  const [detailEx, setDetailEx] = useState<Exercise | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => searchInputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, []);

  const allTags = Array.from(new Set(exercises.flatMap(ex => ex.tags ?? []))).sort();

  const filtered = exercises.filter(ex => {
    const matchSearch = !search || ex.name.toLowerCase().includes(search.toLowerCase());
    const matchTags = activeTags.length === 0 || activeTags.every(t => (ex.tags ?? []).includes(t));
    return matchSearch && matchTags;
  }).slice(0, 80);

  // Fix 2 — scroll til top når filter ændres
  useEffect(() => {
    resultsRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [filtered.length, search, activeTags.join(',')]);

  function toggleTag(tag: string) {
    setActiveTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
  }

  return (
    <>
      {/* Fullscreen overlay */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'var(--bg)',
        display: 'flex', flexDirection: 'column',
      }}>
        {/* Header */}
        <div style={{
          background: 'var(--bg-card)',
          borderBottom: '1px solid var(--border)',
          padding: '12px 16px',
          flexShrink: 0,
          paddingTop: 'calc(12px + env(safe-area-inset-top))',
        }}>
          {/* Titel + luk */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 20, color: sectionType.color }}>
              {sectionType.label}
            </h2>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28, color: 'var(--text2)', padding: '4px 8px', lineHeight: 1, minHeight: 44, display: 'flex', alignItems: 'center' }}>×</button>
          </div>

          {/* Søgefelt */}
          <input
            ref={searchInputRef}
            type="search"
            inputMode="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Søg øvelse…"
            style={{ ...inputSm, marginBottom: 8, fontSize: 16, padding: '10px 12px', minHeight: 44 }}
          />

          {/* Tag-filter pills */}
          {allTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {allTags.map(tag => {
                const active = activeTags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    style={{
                      fontSize: 12, borderRadius: 20, padding: '8px 16px', border: 'none',
                      cursor: 'pointer', fontWeight: active ? 600 : 400,
                      background: active ? sectionType.color : 'var(--bg-input)',
                      color: active ? '#fff' : 'var(--text2)',
                      transition: 'background 0.12s',
                      minHeight: 30,
                    }}
                  >{tag}</button>
                );
              })}
            </div>
          )}
        </div>

        {/* Resultatliste */}
        <div
          ref={resultsRef}
          style={{
            overflowY: 'auto', flex: 1,
            WebkitOverflowScrolling: 'touch' as React.CSSProperties['WebkitOverflowScrolling'],
          }}
        >
          {filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: '32px 16px' }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🔍</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text2)', marginBottom: 4 }}>
                Ingen øvelser fundet
              </div>
              <div style={{ fontSize: 13, color: 'var(--text3)' }}>
                Prøv en anden søgning eller tilføj en fri øvelse nedenfor.
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {filtered.map(ex => {
              const added = alreadyAdded.includes(ex.id);
              return (
                <ExercisePickerCard
                  key={ex.id}
                  ex={ex}
                  added={added}
                  accentColor={sectionType.color}
                  onPick={() => { if (!added) onPick(ex); }}
                  onDetail={() => setDetailEx(ex)}
                />
              );
            })}

            {/* Fri øvelse */}
            <div
              onClick={() => setShowFree(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '14px 16px',
                borderTop: '1px dashed var(--border2)',
                cursor: 'pointer',
                paddingBottom: 'calc(16px + env(safe-area-inset-bottom))',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-input)')}
              onMouseLeave={e => (e.currentTarget.style.background = '')}
            >
              <span style={{ fontSize: 18 }}>✏️</span>
              <span style={{ fontSize: 15, color: 'var(--text2)', fontStyle: 'italic' }}>+ Fri øvelse…</span>
            </div>
          </div>
        </div>
      </div>

      {showFree && (
        <FreeExerciseModal
          initialName={search}
          onAddFree={name => {
            onPick({ id: '', name, default_mins: 5 } as Exercise);
            setShowFree(false);
          }}
          onAddCatalog={ex => {
            onPick(ex);
            setShowFree(false);
          }}
          onClose={() => setShowFree(false)}
        />
      )}

      {detailEx && (
        <ExerciseDetailModal ex={detailEx} onClose={() => setDetailEx(null)} />
      )}
    </>
  );
}

// ─── ExercisePickerCard ───────────────────────────────────────────────────────

function ExercisePickerCard({ ex, added, accentColor, onPick, onDetail }: {
  ex: Exercise;
  added: boolean;
  accentColor: string;
  onPick: () => void;
  onDetail: () => void;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      padding: '12px 16px',
      borderBottom: '1px solid var(--border)',
      background: added ? 'var(--bg-input)' : 'var(--bg-card)',
      opacity: added ? 0.65 : 1,
    }}>
      {/* Venstre: navn + tags — klik åbner detalje */}
      <div
        onClick={onDetail}
        style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
      >
        <div style={{
          fontWeight: 600, fontSize: 15, color: 'var(--text)',
          marginBottom: 5, lineHeight: 1.3,
        }}>
          {ex.name}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          {(ex.tags ?? []).map(t => (
            <span key={t} style={{
              fontSize: 11, background: 'var(--bg-input)', border: '1px solid var(--border)',
              borderRadius: 20, padding: '2px 8px', color: 'var(--text2)',
            }}>{t}</span>
          ))}
          {ex.default_mins ? (
            <span style={{ fontSize: 11, color: 'var(--text3)' }}>⏱ {ex.default_mins} min</span>
          ) : null}
          {ex.stars > 0 && (
            <span style={{ fontSize: 11, color: '#f59e0b' }}>{'★'.repeat(ex.stars)}</span>
          )}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>ℹ︎ Se detaljer</div>
      </div>

      {/* Højre: tilføj-knap */}
      {added ? (
        <span style={{ fontSize: 12, color: accentColor, fontWeight: 600, flexShrink: 0 }}>✓ Tilføjet</span>
      ) : (
        <button
          onClick={onPick}
          style={{
            background: accentColor, color: '#fff', border: 'none',
            borderRadius: 8, padding: '12px 24px', fontSize: 14,
            fontWeight: 700, cursor: 'pointer', flexShrink: 0,
            minHeight: 44,
          }}
        >+ Tilføj</button>
      )}
    </div>
  );
}

// ─── SaveToCatalogModal ───────────────────────────────────────────────────────

function SaveToCatalogModal({ name, onSave, onClose }: {
  name: string;
  onSave: (exerciseId: string, exerciseName: string, catalog: 'hal' | 'fys', tags: string[]) => void;
  onClose: () => void;
}) {
  const [catalog, setCatalog] = useState<'hal' | 'fys'>('hal');
  const [tags, setTags] = useState<string[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.fetchExerciseTags().then(setAllTags).catch(() => {});
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await api.post<{ id: string }>('/api/exercises', {
        name, catalog, tags, age_groups: [],
      });
      setDone(true);
      setTimeout(() => { onSave(res.id, name, catalog, tags); onClose(); }, 800);
    } catch {
      setSaving(false);
      alert('Fejl ved gem til katalog');
    }
  }

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', inset: 0, zIndex: 600,
      background: 'rgba(0,0,0,0.45)',
    }} onClick={onClose}>
      <div className="modal-sheet" style={{
        background: 'var(--bg-card)', borderRadius: 16, padding: 24,
        width: '100%', maxWidth: 380, maxHeight: '80vh', overflowY: 'auto',
        boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
      }} onClick={e => e.stopPropagation()}>
        <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-heading)', fontSize: 20 }}>Gem til katalog</h2>
        <div style={{ fontSize: 14, color: 'var(--text2)', marginBottom: 16 }}>"{name}"</div>

        {done ? (
          <p style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Gemt til katalog!</p>
        ) : (
          <>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>Katalog</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['hal', 'fys'] as const).map(c => (
                  <button key={c} onClick={() => setCatalog(c)} style={{
                    flex: 1, padding: '8px 0', borderRadius: 8, fontSize: 14, fontWeight: 600,
                    background: catalog === c ? 'var(--accent)' : 'var(--bg-input)',
                    color: catalog === c ? '#fff' : 'var(--text2)',
                    border: `1px solid ${catalog === c ? 'var(--accent)' : 'var(--border2)'}`,
                    cursor: 'pointer',
                  }}>{c === 'hal' ? 'Hal' : 'Fysisk'}</button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>Tags</div>
              <TagInput value={tags} onChange={setTags} allTags={allTags} placeholder="Søg eller opret tag…" />
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={onClose} style={{ ...btnGhost }}>Annuller</button>
              <button
                onClick={handleSave} disabled={saving}
                style={{
                  background: 'var(--accent)', color: '#fff', border: 'none',
                  borderRadius: 8, padding: '12px 24px', fontSize: 14, cursor: 'pointer',
                  opacity: saving ? 0.5 : 1,
                }}
              >{saving ? '…' : 'Gem'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── DragHandle ──────────────────────────────────────────────────────────────
// Bruges til både øvelse-rækker og sektion-headers.
// Native touchstart-listener (passive:false) — React onTouchStart kan ikke
// kalde preventDefault() da React registrerer passive listeners som standard.

function DragHandle({ onDragStart, padding = '8px 10px', extraStyle }: {
  onDragStart?: (startY: number) => void;
  padding?: string;
  extraStyle?: React.CSSProperties;
}) {
  const handleRef = useRef<HTMLSpanElement>(null);
  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;

  useEffect(() => {
    const el = handleRef.current;
    if (!el) return;
    const handler = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onDragStartRef.current?.(e.touches[0].clientY);
    };
    el.addEventListener('touchstart', handler, { passive: false });
    return () => el.removeEventListener('touchstart', handler);
  }, []);

  return (
    <span
      ref={handleRef}
      onPointerDown={e => {
        if (e.pointerType !== 'touch') {
          e.preventDefault();
          e.stopPropagation();
          onDragStartRef.current?.(e.clientY);
        }
      }}
      style={{
        fontSize: 20, color: 'var(--text3)', flexShrink: 0,
        cursor: 'grab', touchAction: 'none',
        lineHeight: 1, padding,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        ...extraStyle,
      } as React.CSSProperties}
      title="Træk for at flytte"
    >⠿</span>
  );
}

function ExerciseRow({ ex, exerciseDef, canEdit, isDragging, onDragStart,
  onDelete, onClickName, onUpdate, onNewExercise, blockId, onUnlinkBlock,
}: {
  ex: SectionExercise;
  exerciseDef: Exercise | undefined;
  canEdit: boolean;
  isDragging?: boolean;
  onDragStart?: (startY: number) => void;
  onDelete: () => void;
  onClickName: () => void;
  onUpdate: (patch: Partial<SectionExercise>) => void;
  onNewExercise: (ex: Exercise) => void;
  blockId?: string;
  onUnlinkBlock?: () => void;
}) {
  const [showSaveToCatalog, setShowSaveToCatalog] = useState(false);
  const [nameFocused, setNameFocused] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const [fixedPos, setFixedPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const isFree = !ex.id;
  const displayName = ex.customName || exerciseDef?.name || ex.id || '—';

  function handleNameFocus() {
    const rect = rowRef.current?.getBoundingClientRect();
    if (rect) {
      const margin = 8;
      setFixedPos({
        left: margin,
        top: rect.top,
        width: window.innerWidth - margin * 2,
      });
    }
    setNameFocused(true);
  }

  return (
    <div ref={rowRef} style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '9px 12px', borderRadius: 6,
      background: isDragging ? 'var(--accent-light)' : 'var(--bg-input)',
      border: isDragging ? '1px solid var(--accent)' : '1px solid var(--border)',
      marginBottom: 5,
      opacity: 1,
      transition: 'opacity 0.15s, background 0.1s, border-color 0.1s',
      userSelect: 'none',
      position: 'relative',
    }}>
      {/* Drag handle */}
      {canEdit && <DragHandle onDragStart={onDragStart} extraStyle={{ marginLeft: -4, marginRight: 4 }} />}

      {/* Navn */}
      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        {isFree && canEdit ? (
          <input
            value={ex.customName ?? ''}
            onChange={e => onUpdate({ customName: e.target.value })}
            onFocus={handleNameFocus}
            onBlur={() => setNameFocused(false)}
            placeholder="Fri øvelse…"
            title={ex.customName || undefined}
            style={{
              ...inputSm,
              textOverflow: 'ellipsis',
              ...(nameFocused && fixedPos ? {
                position: 'fixed', left: fixedPos.left, top: fixedPos.top,
                width: fixedPos.width, zIndex: 1000,
                boxShadow: '0 2px 12px rgba(0,0,0,0.25)',
              } : {}),
            }}
          />
        ) : (
          <span
            onClick={!isFree ? onClickName : undefined}
            style={{
              fontSize: 14, fontWeight: 500,
              textDecoration: !isFree ? 'underline dotted' : 'none',
              color: 'var(--text)',
              cursor: !isFree ? 'pointer' : 'default',
            }}
          >{displayName}</span>
        )}
      </div>

      {/* Minutter — skjules for øvelser i en blok (tid er defineret på blok-niveau) */}
      {!blockId && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
          {canEdit ? (
            <input
              type="number"
              value={ex.mins || ''}
              onChange={e => onUpdate({ mins: Number(e.target.value) || 0 })}
              min={1}
              style={{ ...inputSm, width: 50, textAlign: 'center', padding: '3px 5px' }}
            />
          ) : (
            <span style={{ fontSize: 13, color: 'var(--text2)' }}>{ex.mins}</span>
          )}
          <span style={{ fontSize: 12, color: 'var(--text3)' }}>min</span>
        </div>
      )}

      {/* Gem til katalog (kun fri øvelse med navn) */}
      {canEdit && isFree && ex.customName?.trim() && (
        <button
          onClick={() => setShowSaveToCatalog(true)}
          title="Gem til katalog"
          style={{ ...btnGhost, padding: '4px 8px', flexShrink: 0, fontSize: 13 }}
        >📚</button>
      )}

      {/* Fjern fra blok */}
      {canEdit && blockId && onUnlinkBlock && (
        <button
          onClick={onUnlinkBlock}
          title="Fjern fra blok"
          style={{ ...btnGhost, padding: '4px 8px', flexShrink: 0, fontSize: 11, color: '#3b82f6' }}
        >⊠</button>
      )}

      {/* Slet */}
      {canEdit && (
        <button
          onClick={onDelete}
          style={{ ...btnGhost, padding: '4px 8px', color: 'var(--red)', flexShrink: 0, fontSize: 14 }}
        >×</button>
      )}

      {showSaveToCatalog && (
        <SaveToCatalogModal
          name={ex.customName ?? ''}
          onSave={(exerciseId, exerciseName, catalog, tags) => {
            onNewExercise({
              id: exerciseId, name: exerciseName, catalog, tags,
              age_groups: [], stars: 0, created_at: '', updated_at: '',
            });
            onUpdate({ id: exerciseId, customName: undefined });
          }}
          onClose={() => setShowSaveToCatalog(false)}
        />
      )}
    </div>
  );
}

// ─── SectionBlock ─────────────────────────────────────────────────────────────

function SectionBlock({ section, sectionType, sectionIndex, exercises, canEdit, teamId, isDragging,
  onUpdate, onRemove, onDragStart, onToast, onAISuggest, onNewExercise, onExerciseUpdated,
}: {
  section: Section;
  sectionType: SectionType | undefined;
  sectionIndex: number;
  exercises: Exercise[];
  canEdit: boolean;
  teamId: string;
  isDragging?: boolean;
  onUpdate: (patch: Partial<Section>) => void;
  onRemove: () => void;
  onDragStart?: (startY: number) => void;
  onToast: (msg: string) => void;
  onAISuggest?: () => void;
  onNewExercise: (ex: Exercise) => void;
  onExerciseUpdated: (ex: Exercise) => void;
}) {
  const [showPicker, setShowPicker] = useState(false);
  const [detailEx, setDetailEx] = useState<Exercise | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [showLoadSection, setShowLoadSection] = useState(false);
  const [editBlockId, setEditBlockId] = useState<string | null>(null);
  const [pendingBlockId, setPendingBlockId] = useState<string | null>(null);
  const [pendingBlockConfig, setPendingBlockConfig] = useState<StationBlock | null>(null);

  // Drag-and-drop state for exercises
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const dragNodeRef = useRef<{ startY: number; rowHeight: number; total: number; idx: number } | null>(null);
  const exerciseListRef = useRef<HTMLDivElement>(null);

  const color = sectionType?.color ?? '#6b6b6b';
  const label = sectionType?.label ?? section.type;
  const exList = section.exercises ?? [];
  const total = exList.length;

  function updateExercise(idx: number, patch: Partial<SectionExercise>) {
    const exs = [...exList];
    exs[idx] = { ...exs[idx], ...patch };
    onUpdate({ exercises: exs });
  }

  function removeExercise(idx: number) {
    onUpdate({ exercises: exList.filter((_, i) => i !== idx) });
  }

  function addExercise(ex: Exercise) {
    const usedMins = exList.reduce((s, e) => s + (e.mins || 0), 0);
    const remaining = section.mins - usedMins;
    const isFree = !ex.id;
    const newEx: SectionExercise = {
      id: isFree ? undefined : ex.id,
      customName: isFree ? ex.name : undefined,
      mins: ex.default_mins ?? Math.max(1, Math.min(remaining, 10)),
      done: false,
    };
    onUpdate({ exercises: [...exList, newEx] });
  }

  function handleDragStart(idx: number, startY: number) {
    if (!canEdit) return;
    const container = exerciseListRef.current;
    // Mål den trukne række direkte for præcis højde
    const draggedChild = container?.children[idx] as HTMLElement | undefined;
    const firstChild = container?.children[0] as HTMLElement | undefined;
    const measuredRow = draggedChild ?? firstChild;
    const rowHeight = measuredRow ? measuredRow.getBoundingClientRect().height + 5 : 52; // +5 = marginBottom
    // anchorY = viewport-Y for toppen af den trukne række
    const anchorY = measuredRow ? measuredRow.getBoundingClientRect().top : (startY - idx * rowHeight);
    dragNodeRef.current = { startY, rowHeight, total: exList.length, idx };
    setDragIdx(idx);
    setDropIdx(idx);
    document.body.style.userSelect = 'none';

    const updateDrop = (clientY: number) => {
      if (!dragNodeRef.current) return;
      const { rowHeight, total } = dragNodeRef.current;
      // Beregn position relativt til containerens top via anchorY
      const containerTop = anchorY - idx * rowHeight;
      const relY = clientY - containerTop;
      const rawDrop = Math.floor(relY / rowHeight);
      setDropIdx(Math.max(0, Math.min(total - 1, rawDrop)));
    };

    const commit = () => {
      document.body.style.userSelect = '';
      if (dragNodeRef.current !== null) {
        const { idx: fromIdx } = dragNodeRef.current;
        setDropIdx(prev => {
          if (prev !== null && prev !== fromIdx) {
            const exs = [...exList];
            const [moved] = exs.splice(fromIdx, 1);
            exs.splice(prev, 0, moved);
            onUpdate({ exercises: exs });
          }
          return null;
        });
      }
      dragNodeRef.current = null;
      setDragIdx(null);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };

    const onPointerMove = (ev: PointerEvent) => updateDrop(ev.clientY);
    const onPointerUp = () => commit();
    const onTouchMove = (ev: TouchEvent) => { ev.preventDefault(); updateDrop(ev.touches[0].clientY); };
    const onTouchEnd = () => commit();

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  }

  const alreadyAddedIds = exList.filter(e => !!e.id).map(e => e.id!);

  return (
    <div style={{
      borderLeft: `4px solid ${color}`,
      border: `1px solid var(--border)`,
      borderRadius: 8, marginBottom: 10, overflow: 'hidden',
    }}>
      {/* Header */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '9px 10px 9px 10px', background: isDragging ? 'var(--accent-light)' : 'var(--bg-input)',
          cursor: 'pointer',
          borderBottom: collapsed ? 'none' : '1px solid var(--border)',
          flexWrap: 'nowrap',
          transition: 'background 0.1s',
        }}
        onClick={() => setCollapsed(c => !c)}
      >
        {/* Drag handle */}
        {canEdit && (
          <DragHandle onDragStart={onDragStart} padding="4px 3px" />
        )}

        {/* Chevron */}
        <span style={{
          fontSize: 13, color: 'var(--text3)', flexShrink: 0,
          transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s', display: 'inline-block',
        }}>▾</span>

        {/* Label — kan bre op på flere linjer */}
        <span style={{
          fontFamily: 'var(--font-heading)', fontSize: 13, fontWeight: 700,
          letterSpacing: '0.07em', textTransform: 'uppercase',
          color, flex: 1, minWidth: 0, wordBreak: 'break-word',
        }}>
          {sectionIndex}. {label}
        </span>

        {/* Øvelses-tæller */}
        {total > 0 && (
          <span style={{ fontSize: 12, flexShrink: 0, color: 'var(--text3)' }}>
            {total} øv
          </span>
        )}

        {/* Stationsblok-indikator i header — vises hvis der er blokke */}
        {Object.values(section.blocks ?? {}).map((blk, i) => (
          <span key={i} style={{
            fontSize: 12, flexShrink: 0,
            background: '#dbeafe', color: '#1d4ed8',
            border: '1px solid #93c5fd',
            borderRadius: 4, padding: '1px 6px',
          }}>{blk.rotate ? '🔁' : '🔀'}</span>
        ))}

        {/* Collapsed: vis antal + tid */}
        {collapsed && (
          <span style={{ fontSize: 12, color: 'var(--text3)', flexShrink: 0 }}>
            {total > 0 ? `${total} øv · ` : ''}{section.mins} min
          </span>
        )}

        {/* Ikke collapsed: mins + slet — gruppe er rykket til body */}
        {!collapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
            {/* Minutter */}
            {canEdit ? (
              <input
                type="number"
                value={section.mins || ''}
                onChange={e => onUpdate({ mins: Number(e.target.value) || 0 })}
                min={1} max={240}
                style={{ ...inputSm, width: 44, textAlign: 'center', padding: '3px 4px', fontSize: 15, fontWeight: 700 }}
              />
            ) : (
              <span style={{ fontSize: 14, fontWeight: 700, color }}>{section.mins}</span>
            )}
            <span style={{ fontSize: 12, color: 'var(--text2)' }}>min</span>

            {/* Slet sektion — altid synlig, flexShrink: 0 */}
            {canEdit && (
              <button onClick={onRemove} style={{ ...btnGhost, padding: '8px 12px', color: 'var(--red)', fontSize: 15, flexShrink: 0 }}>✕</button>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      {!collapsed && (
        <div style={{ padding: '10px 12px 12px', background: 'var(--bg-card)' }}>
          {/* Note */}
          {canEdit && (
            <input
              value={section.note ?? ''}
              onChange={e => onUpdate({ note: e.target.value })}
              placeholder="Note til sektionen…"
              style={{ ...inputSm, marginBottom: 8 }}
            />
          )}
          {!canEdit && section.note && (
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--text2)', fontStyle: 'italic' }}>{section.note}</p>
          )}

          {/* AI + Stationer + Øvelse + skabelon — samme række */}
          {canEdit && (
            <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <button
                title="AI-forslag til denne sektion"
                style={{ ...btnGhost, border: '1px solid #7c3aed', color: '#7c3aed', padding: '8px 12px', fontSize: 13 }}
                onClick={e => { e.stopPropagation(); onAISuggest?.(); }}
              >✨</button>
              <button
                title="Tilføj stationsblok"
                style={{ ...btnGhost, border: '1px solid #2563eb', color: '#2563eb', padding: '8px 12px', fontSize: 13 }}
                onClick={() => {
                  const blockId = uid();
                  const config: StationBlock = { rotate: true, mins: 5 };
                  setPendingBlockId(blockId);
                  setPendingBlockConfig(config);
                }}
              >⊞ Stationer</button>
              <button
                onClick={() => setShowPicker(true)}
                style={{ ...btnGhost, borderColor: color, color, padding: '8px 16px', fontSize: 13, fontWeight: 600, flex: 1 }}
              >+ Øvelse</button>
              <button
                onClick={() => setShowLoadSection(true)}
                title="Indlæs sektionsskabelon"
                style={{ ...btnGhost, padding: '8px 16px', fontSize: 13 }}
              >📋</button>
            </div>
          )}

          <div ref={exerciseListRef}>
            {exList.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text3)', margin: '4px 0', textAlign: 'center' }}>Ingen øvelser</p>
            ) : (() => {
              // Build display order: show drop indicator by reordering visually
              const displayList = [...exList.map((ex, i) => ({ ex, origIdx: i }))];
              if (dragIdx !== null && dropIdx !== null && dragIdx !== dropIdx) {
                const [removed] = displayList.splice(dragIdx, 1);
                displayList.splice(dropIdx, 0, removed);
              }

              // Grupper øvelser: saml blok-sekvenser og fritliggende øvelser
              // En blok-gruppe er alle på hinanden følgende øvelser med samme block-id
              type DisplayItem =
                | { type: 'solo'; entry: typeof displayList[0] }
                | { type: 'block'; blockId: string; entries: typeof displayList };

              const grouped: DisplayItem[] = [];
              for (let i = 0; i < displayList.length; i++) {
                const entry = displayList[i];
                const bid = entry.ex.block;
                if (bid && section.blocks?.[bid]) {
                  // Saml alle øvelser med samme blockId (ikke nødvendigvis i rækkefølge — vis dem samlet)
                  // Find allerede eksisterende block-gruppe
                  const existing = grouped.find(g => g.type === 'block' && g.blockId === bid) as Extract<DisplayItem, { type: 'block' }> | undefined;
                  if (existing) {
                    existing.entries.push(entry);
                  } else {
                    grouped.push({ type: 'block', blockId: bid, entries: [entry] });
                  }
                } else {
                  grouped.push({ type: 'solo', entry });
                }
              }

              return grouped.map((item, gIdx) => {
                if (item.type === 'solo') {
                  const { ex, origIdx } = item.entry;
                  const exDef = exercises.find(e => e.id === ex.id);
                  const isD = origIdx === dragIdx;
                  return (
                    <ExerciseRow
                      key={`solo-${origIdx}`}
                      ex={ex}
                      exerciseDef={exDef}
                      canEdit={canEdit}
                      isDragging={isD}
                      onDragStart={startY => handleDragStart(origIdx, startY)}
                      onDelete={() => removeExercise(origIdx)}
                      onClickName={() => exDef && setDetailEx(exDef)}
                      onUpdate={patch => updateExercise(origIdx, patch)}
                      onNewExercise={onNewExercise}
                    />
                  );
                }

                // Blok-container
                const { blockId, entries } = item;
                const blk = section.blocks![blockId];
                const blkMins = blk.mins ?? 5;

                return (
                  <div key={`block-${blockId}-${gIdx}`} style={{
                    border: '2px solid #2563eb',
                    borderRadius: 8,
                    marginBottom: 8,
                    overflow: 'hidden',
                  }}>
                    {/* Blok-header */}
                    <div
                      style={{
                        background: '#eff6ff',
                        borderBottom: '1px solid #bfdbfe',
                        padding: '6px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        cursor: canEdit ? 'pointer' : 'default',
                      }}
                      onClick={canEdit ? () => setEditBlockId(blockId) : undefined}
                    >
                      <span style={{ fontSize: 13, color: '#1d4ed8', fontWeight: 700 }}>
                        {blk.rotate ? '🔁 Rotation' : '🔀 Opdelt'}
                      </span>
                      <span style={{ fontSize: 12, color: '#3b82f6' }}>
                        {blkMins} min
                      </span>
                      {canEdit && (
                        <>
                          <span style={{ marginLeft: 'auto', fontSize: 11, color: '#60a5fa' }}>✏️ Rediger</span>
                          <button
                            title="Slet stationsblok"
                            onClick={e => {
                              e.stopPropagation();
                              const newExs = exList.map(ex => ex.block === blockId
                                ? { ...ex, block: undefined, fixed: undefined, who: undefined }
                                : ex
                              );
                              const updated = normalizeBlocks({ ...section, exercises: newExs, blocks: { ...(section.blocks ?? {}) } });
                              onUpdate({ exercises: updated.exercises, blocks: updated.blocks });
                            }}
                            style={{
                              background: 'none', border: 'none', cursor: 'pointer',
                              padding: '0 2px', fontSize: 14, color: '#93c5fd', lineHeight: 1,
                            }}
                          >×</button>
                        </>
                      )}
                    </div>

                    {/* Øvelser i blokken */}
                    <div style={{ padding: '4px 6px 4px' }}>
                      {entries.map(({ ex, origIdx }, eIdx) => {
                        const exDef = exercises.find(e => e.id === ex.id);
                        const isD = origIdx === dragIdx;
                        return (
                          <div key={`blk-ex-${origIdx}`}>
                            {eIdx > 0 && (
                              <div style={{
                                textAlign: 'center', fontSize: 11, color: '#60a5fa',
                                margin: '1px 0', userSelect: 'none',
                              }}>
                                {blk.rotate ? '🔁' : '🔀'}
                              </div>
                            )}
                            <ExerciseRow
                              ex={ex}
                              exerciseDef={exDef}
                              canEdit={canEdit}
                              isDragging={isD}
                              onDragStart={startY => handleDragStart(origIdx, startY)}
                              onDelete={() => {
                                const newExs = exList.filter((_, i) => i !== origIdx);
                                const updated = normalizeBlocks({ ...section, exercises: newExs });
                                onUpdate({ exercises: updated.exercises, blocks: updated.blocks });
                              }}
                              onClickName={() => exDef && setDetailEx(exDef)}
                              onUpdate={patch => updateExercise(origIdx, patch)}
                              onNewExercise={onNewExercise}
                              blockId={blockId}
                              onUnlinkBlock={() => updateExercise(origIdx, { block: undefined, fixed: undefined, who: undefined })}
                            />
                          </div>
                        );
                      })}
                      {/* Tilføj til blok-knap */}
                      {canEdit && (
                        <button
                          onClick={() => {
                            setPendingBlockId(blockId);
                            setShowPicker(true);
                          }}
                          style={{
                            width: '100%', marginTop: 4,
                            background: 'none', border: '1px dashed #93c5fd',
                            borderRadius: 6, padding: '10px 0', fontSize: 14,
                            color: '#3b82f6', cursor: 'pointer',
                          }}
                        >+ øvelse til blok</button>
                      )}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* ExercisePicker */}
      {showPicker && sectionType && (
        <ExercisePicker
          sectionType={sectionType}
          exercises={exercises}
          alreadyAdded={alreadyAddedIds}
          onPick={ex => {
            if (pendingBlockId && pendingBlockConfig) {
              // Tilføj øvelse til blokken — skriv nu blokken til section.blocks
              const usedMins = exList.reduce((s, e) => s + (e.mins || 0), 0);
              const remaining = section.mins - usedMins;
              const isFree = !ex.id;
              const newEx: SectionExercise = {
                id: isFree ? undefined : ex.id,
                customName: isFree ? ex.name : undefined,
                mins: ex.default_mins ?? Math.max(1, Math.min(remaining, 10)),
                done: false,
                block: pendingBlockId,
              };
              const newBlocks = { ...(section.blocks ?? {}), [pendingBlockId]: pendingBlockConfig };
              onUpdate({ exercises: [...exList, newEx], blocks: newBlocks });
              setPendingBlockId(null);
              setPendingBlockConfig(null);
            } else if (pendingBlockId && !pendingBlockConfig) {
              // Tilføj øvelse til eksisterende blok (ingen pendingConfig)
              const usedMins = exList.reduce((s, e) => s + (e.mins || 0), 0);
              const remaining = section.mins - usedMins;
              const isFree = !ex.id;
              const newEx: SectionExercise = {
                id: isFree ? undefined : ex.id,
                customName: isFree ? ex.name : undefined,
                mins: ex.default_mins ?? Math.max(1, Math.min(remaining, 10)),
                done: false,
                block: pendingBlockId,
              };
              onUpdate({ exercises: [...exList, newEx] });
              setPendingBlockId(null);
            } else {
              addExercise(ex);
            }
            setShowPicker(false);
          }}
          onClose={() => {
            setShowPicker(false);
            if (pendingBlockConfig) {
              // Ny blok — kassér den (ingen øvelse valgt, blokken er ikke skrevet til section.blocks)
              setPendingBlockId(null);
              setPendingBlockConfig(null);
            } else {
              // Eksisterende blok — ryd blot pendingBlockId
              setPendingBlockId(null);
              const updated = normalizeBlocks(section);
              if (updated.blocks !== section.blocks) onUpdate({ blocks: updated.blocks });
            }
          }}
        />
      )}

      {/* StationBlockModal — rediger eksisterende blok */}
      {editBlockId && section.blocks?.[editBlockId] && (
        <StationBlockModal
          block={section.blocks[editBlockId]}
          onSave={patch => {
            const newBlocks = { ...(section.blocks ?? {}), [editBlockId]: patch };
            onUpdate({ blocks: newBlocks });
            setEditBlockId(null);
          }}
          onDelete={() => {
            // Fjern blok-reference fra alle øvelser, ryd op i blocks-record
            const newExs = exList.map(e => e.block === editBlockId
              ? { ...e, block: undefined, fixed: undefined, who: undefined }
              : e
            );
            const updated = normalizeBlocks({ ...section, exercises: newExs, blocks: { ...(section.blocks ?? {}) } });
            onUpdate({ exercises: updated.exercises, blocks: updated.blocks });
            setEditBlockId(null);
          }}
          onClose={() => setEditBlockId(null)}
        />
      )}

      {/* StationBlockModal — ny blok (pendingBlockId, ingen øvelser endnu) */}
      {pendingBlockId && pendingBlockConfig && !showPicker && (
        <StationBlockModal
          block={pendingBlockConfig}
          onSave={patch => {
            // Gem kun i pendingBlockConfig — skriv IKKE til section.blocks endnu.
            // Blokken skrives til section.blocks først når en øvelse vælges i onPick.
            setPendingBlockConfig(patch);
            setShowPicker(true);
          }}
          onDelete={() => {
            setPendingBlockId(null);
            setPendingBlockConfig(null);
          }}
          onClose={() => {
            // Luk uden at gemme — kassér den ventende blok
            setPendingBlockId(null);
            setPendingBlockConfig(null);
          }}
        />
      )}

      {/* Øvelse-detalje modal */}
      {detailEx && (
        <ExerciseDetailModal
          ex={detailEx}
          canEdit={canEdit}
          onUpdated={updated => { onExerciseUpdated(updated); setDetailEx(updated); }}
          onClose={() => setDetailEx(null)}
        />
      )}

      {/* Indlæs sektionsskabelon */}
      {showLoadSection && sectionType && (
        <LoadSectionTemplateModal
          teamId={teamId}
          sectionTypeId={sectionType.id}
          sectionTypeLabel={sectionType.label}
          exerciseCount={exList.length}
          exerciseDefs={exercises}
          onLoad={(exs, blocks) => {
            // Append: skabelonens øvelser tilføjes efter de eksisterende.
            // Blok-id'er omdøbes, så de ikke kolliderer med sektionens egne blokke.
            const idMap: Record<string, string> = {};
            const newBlocks = { ...(section.blocks ?? {}) };
            for (const [oldId, cfg] of Object.entries(blocks ?? {})) {
              const nid = crypto.randomUUID();
              idMap[oldId] = nid;
              newBlocks[nid] = { ...cfg };
            }
            const appended = exs.map(e => {
              if (!e.block) return e;
              return idMap[e.block] ? { ...e, block: idMap[e.block] } : { ...e, block: undefined };
            });
            const updated = normalizeBlocks({ ...section, exercises: [...exList, ...appended], blocks: newBlocks });
            onUpdate({ exercises: updated.exercises, blocks: updated.blocks });
            onToast('Skabelon tilføjet ✓');
          }}
          onClose={() => setShowLoadSection(false)}
        />
      )}
    </div>
  );
}

// ─── LoadTemplateModal (fuld træning) ────────────────────────────────────────

function LoadTemplateModal({ teamId, sectionCount, onLoad, onClose }: {
  teamId: string;
  sectionCount: number;
  onLoad: (sections: Section[]) => void;
  onClose: () => void;
}) {
  const [templates, setTemplates] = useState<import('../lib/types').Template[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.fetchTemplates(teamId, { type: 'training' })
      .then(setTemplates)
      .finally(() => setLoading(false));
  }, [teamId]);

  async function handleDelete(id: string) {
    if (!confirm('Slet skabelon?')) return;
    await api.deleteTemplate(id);
    setTemplates(prev => prev.filter(t => t.id !== id));
  }

  function handleLoad(t: import('../lib/types').Template) {
    const clean = t.sections.map(s => ({
      ...s, id: uid(),
      exercises: (s.exercises ?? []).map(e => ({ ...e, done: false })),
    }));
    onLoad(clean);
    onClose();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        background: 'var(--bg-card)', borderBottom: '1px solid var(--border)',
        padding: '12px 16px', flexShrink: 0,
        paddingTop: 'calc(12px + env(safe-area-inset-top))',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 22 }}>Indlæs træningsskabelon</h2>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28, color: 'var(--text2)', padding: '4px 8px', lineHeight: 1, minHeight: 44, display: 'flex', alignItems: 'center' }}>×</button>
      </div>

      {/* Indhold */}
      <div style={{ overflowY: 'auto', flex: 1, padding: 16 }}>
        {/* Advarsel */}
        {sectionCount > 0 && (
          <div style={{
            background: '#fef3c7', border: '1px solid #f59e0b', borderRadius: 8,
            padding: '11px 20px', marginBottom: 14, fontSize: 13, color: '#78350f',
            display: 'flex', gap: 8, alignItems: 'flex-start',
          }}>
            <span>⚠</span>
            <span>Dette erstatter dine nuværende {sectionCount} sektion{sectionCount !== 1 ? 'er' : ''}.</span>
          </div>
        )}

        {loading ? (
          <p style={{ color: 'var(--text3)', fontSize: 14 }}>Indlæser…</p>
        ) : templates.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text3)' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>📋</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>Ingen træningsskabeloner endnu</div>
            <div style={{ fontSize: 13 }}>Gem en træning som skabelon via 💾 i toolbar.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {templates.map(t => {
              const totalEx = t.sections.reduce((s, sec) => s + (sec.exercises?.length ?? 0), 0);
              return (
                <div
                  key={t.id}
                  onClick={() => handleLoad(t)}
                  style={{
                    padding: '14px 16px', background: 'var(--bg-card)', borderRadius: 10,
                    cursor: 'pointer', transition: 'background 0.12s',
                    border: '1px solid var(--border)',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-light)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-card)')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 3 }}>{t.name}</div>
                      {t.description && (
                        <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 6 }}>{t.description}</div>
                      )}
                      {t.themes && t.themes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                          {t.themes.map(th => (
                            <span key={th} style={{
                              fontSize: 11, fontWeight: 500,
                              background: 'var(--accent-light)', color: 'var(--accent)',
                              borderRadius: 20, padding: '2px 8px',
                            }}>{th}</span>
                          ))}
                        </div>
                      )}
                      <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                        {t.sections?.length ?? 0} sektioner · {totalEx} øvelser
                      </div>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(t.id); }}
                      style={{ ...btnGhost, padding: '4px 8px', color: 'var(--red)', fontSize: 14, flexShrink: 0 }}
                    >✕</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── LoadSectionTemplateModal ─────────────────────────────────────────────────

function LoadSectionTemplateModal({ teamId, sectionTypeId, sectionTypeLabel, exerciseCount, exerciseDefs, onLoad, onClose }: {
  teamId: string;
  sectionTypeId: string;
  sectionTypeLabel: string;
  exerciseCount: number;
  exerciseDefs: Exercise[];
  onLoad: (exercises: SectionExercise[], blocks?: Section['blocks']) => void;
  onClose: () => void;
}) {
  const [templates, setTemplates] = useState<import('../lib/types').Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    api.fetchTemplates(teamId, { type: 'section', section_type: sectionTypeId })
      .then(setTemplates)
      .finally(() => setLoading(false));
  }, [teamId, sectionTypeId]);

  async function handleDelete(id: string) {
    if (!confirm('Slet skabelon?')) return;
    await api.deleteTemplate(id);
    setTemplates(prev => prev.filter(t => t.id !== id));
  }

  function handleLoad(tmpl: import('../lib/types').Template) {
    const raw = tmpl.sections[0];
    if (!raw) return;
    const exercises = raw.exercises.map(e => ({ ...e, done: false }));
    onLoad(exercises, raw.blocks);
    onClose();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 600, background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        background: 'var(--bg-card)', borderBottom: '1px solid var(--border)',
        padding: '12px 16px', flexShrink: 0,
        paddingTop: 'calc(12px + env(safe-area-inset-top))',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: 22 }}>Indlæs sektionsskabelon</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28, color: 'var(--text2)', padding: '4px 8px', lineHeight: 1, minHeight: 44, display: 'flex', alignItems: 'center' }}>×</button>
        </div>
        <div style={{ fontSize: 13, color: 'var(--text2)' }}>
          Viser skabeloner for <strong>{sectionTypeLabel}</strong>
        </div>
      </div>

      {/* Indhold */}
      <div style={{ overflowY: 'auto', flex: 1, padding: 16 }}>
        {/* Advarsel */}
        {exerciseCount > 0 && (
          <div style={{
            background: 'rgba(37, 99, 235, 0.08)', border: '1px solid var(--blue)', borderRadius: 8,
            padding: '11px 20px', marginBottom: 14, fontSize: 13, color: 'var(--text)',
            display: 'flex', gap: 8, alignItems: 'flex-start',
          }}>
            <span>ℹ️</span>
            <span>Skabelonens øvelser tilføjes efter sektionens nuværende {exerciseCount} øvelse{exerciseCount !== 1 ? 'r' : ''}.</span>
          </div>
        )}

        {loading ? (
          <p style={{ color: 'var(--text3)', fontSize: 14 }}>Indlæser…</p>
        ) : templates.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text3)' }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text2)', marginBottom: 6 }}>
              Ingen skabeloner for {sectionTypeLabel} endnu
            </div>
            <div style={{ fontSize: 13 }}>Gem en sektion som skabelon fra trænings-editoren.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {templates.map(t => {
              const sec = t.sections[0];
              const exList = sec?.exercises ?? [];
              const isExpanded = expandedId === t.id;
              const MAX_SHOW = 8;
              return (
                <div
                  key={t.id}
                  onClick={() => handleLoad(t)}
                  style={{
                    padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 10,
                    cursor: 'pointer', transition: 'background 0.12s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-light)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-input)')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {/* Navn */}
                      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 3 }}>{t.name}</div>

                      {/* Beskrivelse */}
                      {t.description && (
                        <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 6 }}>{t.description}</div>
                      )}

                      {/* Temaer */}
                      {t.themes && t.themes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                          {t.themes.map(th => (
                            <span key={th} style={{
                              fontSize: 11, fontWeight: 500,
                              background: 'var(--accent-light)', color: 'var(--accent)',
                              borderRadius: 20, padding: '2px 8px',
                            }}>{th}</span>
                          ))}
                        </div>
                      )}

                      {/* Tæller + fold-toggle */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 12, color: 'var(--text3)' }}>
                          {exList.length} øvelse{exList.length !== 1 ? 'r' : ''} · {sec?.mins ?? 0} min
                        </span>
                        {exList.length > 0 && (
                          <button
                            onClick={e => { e.stopPropagation(); setExpandedId(isExpanded ? null : t.id); }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--text2)', padding: '0 4px' }}
                          >{isExpanded ? '▾ Skjul' : '▸ Se øvelser'}</button>
                        )}
                      </div>

                      {/* Foldbar øvelseliste */}
                      {isExpanded && (
                        <div style={{ marginTop: 8, paddingLeft: 4 }} onClick={e => e.stopPropagation()}>
                          {exList.slice(0, MAX_SHOW).map((ex, i) => {
                            const defName = ex.id ? exerciseDefs.find(e => e.id === ex.id)?.name : undefined;
                            const displayName = ex.customName ?? defName ?? ex.id ?? '—';
                            return (
                              <div key={i} style={{ fontSize: 13, color: 'var(--text2)', padding: '2px 0', borderBottom: '1px solid var(--border)' }}>
                                {displayName}{ex.mins ? ` · ${ex.mins} min` : ''}
                              </div>
                            );
                          })}
                          {exList.length > MAX_SHOW && (
                            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>+ {exList.length - MAX_SHOW} flere</div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Slet */}
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(t.id); }}
                      style={{ ...btnGhost, padding: '4px 8px', color: 'var(--red)', fontSize: 14, flexShrink: 0 }}
                    >✕</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── SectionList (hoved-eksport) ───────────────────────────────────────────────

// ─── Mini-toast ───────────────────────────────────────────────────────────────
function MiniToast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{
      position: 'fixed', bottom: 90, left: '50%', transform: 'translateX(-50%)',
      zIndex: 700, padding: '10px 20px', borderRadius: 10, fontSize: 14, fontWeight: 600,
      background: 'var(--green)', color: '#fff',
      boxShadow: '0 4px 16px rgba(0,0,0,0.18)', pointerEvents: 'none',
      whiteSpace: 'nowrap',
    }}>{message}</div>
  );
}

export function SectionList({ training, canEdit, onUpdate, onInstantSave: _onInstantSave, onAIWholeTraining, onAISectionIndex, sectionTypes = [], teamAgeGroup }: {
  training: Training;
  canEdit: boolean;
  onUpdate: (patch: Partial<Training>) => void;
  onInstantSave: (patch: Partial<Training>) => void;
  onAIWholeTraining?: () => void;
  onAISectionIndex?: (idx: number) => void;
  sectionTypes?: SectionType[];
  teamAgeGroup?: string;
}) {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [showAddSection, setShowAddSection] = useState(false);
  const [showLoadTemplate, setShowLoadTemplate] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const teamId = training.team_id;

  // Section drag-and-drop state
  const [secDragIdx, setSecDragIdx] = useState<number | null>(null);
  const [secDropIdx, setSecDropIdx] = useState<number | null>(null);
  const secDragRef = useRef<{ startY: number; rowHeight: number; total: number; idx: number } | null>(null);
  const sectionListRef = useRef<HTMLDivElement>(null);

  function handleSectionDragStart(idx: number, startY: number) {
    const container = sectionListRef.current;
    const draggedChild = container?.children[idx] as HTMLElement | undefined;
    const firstChild = container?.children[0] as HTMLElement | undefined;
    const measuredRow = draggedChild ?? firstChild;
    const rowHeight = measuredRow ? measuredRow.getBoundingClientRect().height + 12 : 80; // +12 = margin/gap
    // anchorY = viewport-Y for toppen af den trukne sektion
    const anchorY = measuredRow ? measuredRow.getBoundingClientRect().top : (startY - idx * rowHeight);
    secDragRef.current = { startY, rowHeight, total: sections.length, idx };
    setSecDragIdx(idx);
    setSecDropIdx(idx);
    document.body.style.userSelect = 'none';

    const updateDrop = (clientY: number) => {
      if (!secDragRef.current) return;
      const { rowHeight, total } = secDragRef.current;
      // Beregn position relativt til containerens top via anchorY
      const containerTop = anchorY - idx * rowHeight;
      const relY = clientY - containerTop;
      const rawDrop = Math.floor(relY / rowHeight);
      setSecDropIdx(Math.max(0, Math.min(total - 1, rawDrop)));
    };

    const commit = () => {
      document.body.style.userSelect = '';
      if (secDragRef.current !== null) {
        const { idx: fromIdx } = secDragRef.current;
        setSecDropIdx(prev => {
          if (prev !== null && prev !== fromIdx) {
            const updated = [...sections];
            const [moved] = updated.splice(fromIdx, 1);
            updated.splice(prev, 0, moved);
            updateSections(updated);
          }
          return null;
        });
      }
      secDragRef.current = null;
      setSecDragIdx(null);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };

    const onPointerMove = (ev: PointerEvent) => updateDrop(ev.clientY);
    const onPointerUp = () => commit();
    const onTouchMove = (ev: TouchEvent) => { ev.preventDefault(); updateDrop(ev.touches[0].clientY); };
    const onTouchEnd = () => commit();

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  }

  useEffect(() => {
    if (!teamId) return;
    const params = teamAgeGroup ? { age_group: teamAgeGroup } : undefined;
    api.fetchExercises(params).then(setExercises).catch(() => {});
  }, [teamId, teamAgeGroup]);

  const sections = training.sections ?? [];

  function updateSections(updated: Section[]) {
    onUpdate({ sections: updated });
  }

  function addSection(st: SectionType) {
    updateSections([...sections, { id: uid(), type: st.id, mins: 15, exercises: [] }]);
  }

  function removeSection(idx: number) {
    updateSections(sections.filter((_, i) => i !== idx));
  }

  function updateSection(idx: number, patch: Partial<Section>) {
    const updated = [...sections];
    updated[idx] = { ...updated[idx], ...patch };
    updateSections(updated);
  }




  return (
    <div style={{
      background: 'var(--bg-card)', borderRadius: 14,
      boxShadow: '0 1px 4px rgba(0,0,0,0.07)',
      overflow: 'hidden',
    }}>
      {/* Card-header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '14px 16px', borderBottom: '1px solid var(--border)',
        flexWrap: 'wrap',
      }}>
        <span style={{ fontFamily: 'var(--font-heading)', fontSize: 18, fontWeight: 700, flex: 1 }}>
          Sektioner & øvelser
        </span>

        {/* Indlæs skabelon */}
        <button onClick={() => setShowLoadTemplate(true)} title="Indlæs skabelon" style={{ ...btnGhost, padding: '8px 16px' }}>📋</button>

        {/* AI hele træning */}
        <button
          title="AI-forslag til hele træning"
          style={{ ...btnGhost, border: '1px solid #7c3aed', color: '#7c3aed', padding: '8px 16px' }}
          onClick={onAIWholeTraining}
        >✨ Hele træning</button>

        {/* + Sektion */}
        {canEdit && (
          <button
            onClick={() => setShowAddSection(true)}
            style={{
              background: 'var(--bg-input)', border: '1px solid var(--border2)',
              borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 600,
              cursor: 'pointer', color: 'var(--text)',
            }}
          >+ Sektion</button>
        )}
      </div>

      {/* Varighed-bar */}
      <DurationBar sections={sections} training={training} />

      {/* Sektioner */}
      <div style={{ padding: '12px 12px 16px' }} ref={sectionListRef}>
        {sections.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text3)', fontSize: 14 }}>
            Ingen sektioner — klik "+ Sektion" for at begynde.
          </div>
        ) : (() => {
          // Build display order with drag preview
          const displayList = [...sections.map((sec, i) => ({ sec, origIdx: i }))];
          if (secDragIdx !== null && secDropIdx !== null && secDragIdx !== secDropIdx) {
            const [removed] = displayList.splice(secDragIdx, 1);
            displayList.splice(secDropIdx, 0, removed);
          }
          return displayList.map(({ sec, origIdx }, displayIdx) => {
            const st = sectionTypes.find(t => t.id === sec.type);
            const isDragging = origIdx === secDragIdx;
            return (
              <SectionBlock
                key={sec.id}
                section={sec}
                sectionType={st}
                sectionIndex={displayIdx + 1}
                exercises={exercises}
                canEdit={canEdit}
                teamId={teamId}
                isDragging={isDragging}
                onUpdate={patch => updateSection(origIdx, patch)}
                onRemove={() => removeSection(origIdx)}
                onDragStart={startY => handleSectionDragStart(origIdx, startY)}

                onToast={setToast}
                onAISuggest={onAISectionIndex ? () => onAISectionIndex(origIdx) : undefined}
                onNewExercise={ex => setExercises(prev => [...prev, ex])}
                onExerciseUpdated={updated => setExercises(prev => prev.map(e => e.id === updated.id ? updated : e))}
              />
            );
          });
        })()}
      </div>

      {showAddSection && (
        <AddSectionModal
          sectionTypes={sectionTypes}
          onAdd={addSection}
          onClose={() => setShowAddSection(false)}
        />
      )}
      {showLoadTemplate && (
        <LoadTemplateModal
          teamId={teamId}
          sectionCount={sections.length}
          onLoad={secs => {
            updateSections(secs);
            setToast('Skabelon indlæst ✓');
          }}
          onClose={() => setShowLoadTemplate(false)}
        />
      )}

      {toast && <MiniToast message={toast} onDone={() => setToast(null)} />}
    </div>
  );
}

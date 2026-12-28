import { Trash2 } from 'lucide-react';
import { EditorDialog } from '@/components/furniture/editor-dialog';
import type { SavedView } from '@/lib/home/model';
import { MAX_VIEWS } from '@/lib/home/views';

/** Saved 3D cameras: save the one on screen, go to one, rename or delete it. */
export function ViewsPanel({ views, onAdd, onShow, onChange, onClose }: { views: SavedView[]; onAdd: () => void; onShow: (view: SavedView) => void; onChange: (views: SavedView[]) => void; onClose: () => void }) {
  return <EditorDialog docked title="Saved views" onClose={onClose}>
    <div className="home-inspector">
      <p className="cad-help">A saved view keeps the place and direction of the camera in this project.</p>
      {views.length > 0 && <ul className="home-views">{views.map(view => <li key={view.id}>
        <button type="button" aria-label={`Show ${view.name}`} onClick={() => onShow(view)}>{view.mode === 'walk' ? 'Walk' : '3D'}</button>
        <input aria-label={`Name of ${view.name}`} defaultValue={view.name} maxLength={80} onBlur={event => { const name = event.target.value.trim(); if (!name) event.target.value = view.name; else if (name !== view.name) onChange(views.map(v => v.id === view.id ? { ...v, name } : v)); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        <button type="button" aria-label={`Delete ${view.name}`} onClick={() => onChange(views.filter(v => v.id !== view.id))}><Trash2 size={15} aria-hidden="true" /></button>
      </li>)}</ul>}
      <div className="cad-dialog-actions"><button type="button" className="cad-primary" disabled={views.length >= MAX_VIEWS} onClick={onAdd}>Save this view</button></div>
      {views.length >= MAX_VIEWS && <p className="cad-help">A project can keep {MAX_VIEWS} views. Delete one to save another.</p>}
    </div>
  </EditorDialog>;
}

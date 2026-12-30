'use client';

import { useState } from 'react';
import { EditorDialog } from '@/components/furniture/editor-dialog';
import type { HomeData } from '@/lib/home/model';
import type { HomeFormat } from './home-export';

const FORMATS: { format: HomeFormat; label: string; note: string }[] = [
  { format: 'dae', label: 'SketchUp (.dae)', note: 'Unzip the download, then use File > Import in SketchUp.' },
  { format: 'glb', label: 'glTF binary (.glb)', note: 'Blender, 3ds Max, web viewers and AR.' },
];

export function HomeExportDialog({ home, name, onClose }: { home: HomeData; name: string; onClose: () => void }) {
  const [working, setWorking] = useState<HomeFormat | null>(null), [message, setMessage] = useState(''), [base, setBase] = useState(false), [ceilings, setCeilings] = useState(false), [emptyOpenings, setEmptyOpenings] = useState(false);
  const empty = !Object.keys(home.elements).length && !home.kitchens?.length;
  const run = async (format: HomeFormat) => {
    setWorking(format); setMessage('');
    try {
      const { exportHome } = await import('./home-export'), result = await exportHome(format, home, name, { base, ceilings, emptyOpenings });
      const url = URL.createObjectURL(result.blob), link = document.createElement('a'); link.href = url; link.download = result.fileName; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage([`Downloaded ${result.fileName}.`, result.noCatalog && 'The material list could not be read, so cabinets have their preview colours.', result.skippedTextures > 0 && `${result.skippedTextures} finish picture${result.skippedTextures > 1 ? 's' : ''} could not be loaded; those faces have a plain colour.`].filter(Boolean).join(' '));
    } catch { setMessage('The file could not be made. Try again.'); }
    finally { setWorking(null); }
  };
  return <EditorDialog title="Export 3D model" onClose={() => { if (!working) onClose(); }}>
    <div className="home-segment" role="group" aria-label="What to export">
      {[{ value: false, label: 'Whole home' }, { value: true, label: 'Designer base' }].map(item => <button type="button" key={item.label} aria-pressed={base === item.value} disabled={Boolean(working)} onClick={() => { setBase(item.value); setMessage(''); }}>{item.label}</button>)}
    </div>
    <label className="home-trace-row"><input type="checkbox" checked={ceilings} disabled={Boolean(working)} onChange={event => setCeilings(event.target.checked)} />Include ceilings</label>
    <label className="home-trace-row"><input type="checkbox" checked={emptyOpenings} disabled={Boolean(working)} onChange={event => setEmptyOpenings(event.target.checked)} />Leave door and window openings empty</label>
    <div className="cad-context" role="group" aria-label="3D model formats">
      {FORMATS.map(item => <button type="button" key={item.format} className="cad-export-format" disabled={Boolean(working) || empty} onClick={() => void run(item.format)}><span>{working === item.format ? 'Preparing…' : item.label}</span><small>{item.note}</small></button>)}
    </div>
    <p className="cad-export-note" role="status">{message || (empty ? 'Draw or import a home first.' : `${base ? 'The building without furniture' : 'The whole home'} at real size, ${emptyOpenings ? 'without doors and windows' : 'with doors and windows closed'}. The SketchUp file also has the 2D plan with the furniture layout on the floor.`)}</p>
  </EditorDialog>;
}

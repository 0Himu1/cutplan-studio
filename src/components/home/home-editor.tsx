'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowLeft, Bookmark, Camera, Check, DoorOpen, Download, Expand, Footprints, TriangleAlert, FolderOpen, Grid3x3, Image as ImageIcon, Lamp, Layers2, Magnet, PanelTop, Redo2, RulerDimensionLine, Save, Scissors, Sun, Tag, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { EditorDialog } from '@/components/furniture/editor-dialog';
import { UnitOptions, useMeasurementUnit } from '@/components/measurement/unit-provider';
import { deleteElements, updateElement } from '@/lib/home/geometry';
import { catalogItem } from '@/lib/home/catalog';
import { moveFurnitureTo, nextTag, withAnchor } from '@/lib/home/placement';
import { layoutWarnings } from '@/lib/home/clearances';
import { historyOf, pushHistory, redoHistory, undoHistory, type HistoryOf } from '@/lib/history';
import { BEAM_DEFAULT, BALCONY_DEFAULT, COLUMN_DEFAULT, DOOR_DEFAULTS, LEVEL_DEFAULT, WALL_DEFAULTS, WINDOW_DEFAULTS, elementLabel, homeKey, type HomeData, type HomeProject, type RoomMeta, type SavedView, type Vec } from '@/lib/home/model';
import { detectRooms, totalArea } from '@/lib/home/rooms';
import { SNAP_LABELS } from '@/lib/home/snap';
import { deleteHome, renameHome, saveHome } from '@/lib/home/store';
import { UNIT_LABELS, UNIT_SHORT, formatArea, formatMeasurement, lengthText, parseLength, type MeasurementUnit } from '@/lib/measurement';
import { HomePlan, type CursorInfo, type Placing, type Selection, type ToolParams, type ViewCommand } from './home-plan';
import { HomeCatalog } from './home-catalog';
import { HomeElevation, type ElevationForm } from './home-elevation';
import { faceOf, roomFaces, type Face } from '@/lib/home/elevation';
import { HomeInspector } from './home-inspector';
import { TracePanel } from './home-trace-panel';
import { useTrace } from './use-trace';
import { ViewsPanel } from './home-views-panel';
import { HomeExportDialog } from './home-export-dialog';
import type { ViewportHandle } from './home-viewport';
import { DEFAULT_VARIANTS, RailToggle, TOOL_KEYS, TOOLS, ToolRail, type Tool, type Variants } from './home-tools';

const KitchenEditor = dynamic(()=>import('./kitchen-editor').then(module=>module.KitchenEditor),{ssr:false});
const TraceDialog = dynamic(() => import('./home-trace-setup').then(module => module.TraceDialog), { ssr: false });
const HomeViewport = dynamic(() => import('./home-viewport').then(module => module.HomeViewport), { ssr: false, loading: () => <p className="cad-center" role="status">Loading 3D view…</p> });

type Mode = 'plan' | '3d' | 'walk' | 'elevation';
type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

const DEFAULT_PARAMS: ToolParams = {
  wallThickness: WALL_DEFAULTS.exterior.thickness, wallHeight: LEVEL_DEFAULT.height,
  doorWidth: DOOR_DEFAULTS.swing.width, doorHeight: DOOR_DEFAULTS.swing.height,
  windowWidth: WINDOW_DEFAULTS.casement.width, windowHeight: WINDOW_DEFAULTS.casement.height, windowSill: WINDOW_DEFAULTS.casement.sill,
  columnWidth: COLUMN_DEFAULT.width, columnDepth: COLUMN_DEFAULT.depth,
  beamWidth: BEAM_DEFAULT.width, beamDepth: BEAM_DEFAULT.depth,
  balconyWidth: BALCONY_DEFAULT.width, balconyProjection: BALCONY_DEFAULT.projection,
};

const HINTS: Record<Tool, string> = {
  select: 'Click to select · drag to move · drag a corner grip to reshape · double-click a room to walk in.',
  pan: 'Drag to pan · scroll to zoom. Hold Space with any tool to pan.',
  wall: 'Click to start · click to add corners · click the first corner, double-click or press Enter to finish · type a number for an exact length · Esc cancels.',
  door: 'Hover a wall and click to place. The side you hover decides which way a swing door opens.',
  window: 'Hover a wall and click to place. It stays clear of other openings.',
  column: 'Click to place a column. It snaps to corners, walls and the grid.',
  beam: 'Click two points or two columns. Beams are overhead, so they draw dashed.',
  balcony: 'Hover an exterior wall; the side you hover is where the balcony projects. Click to place.',
  furniture: 'Pick an item in the catalog, then click in the plan. It attaches to a nearby wall and slides into corners; hold Alt to place freely.',
  measure: 'Click two points to measure. A third click starts again.',
};

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (Boolean(target.closest('input,select,textarea,[contenteditable=true]')) || Boolean(target.closest('dialog:not(.cad-dock)')));

export function HomeEditor({ project }: { project: HomeProject }) {
  const initial = useMemo<HomeData>(() => ({ level: project.level, nodes: project.nodes, elements: project.elements, roomMeta: project.roomMeta,...(project.joins?{joins:project.joins}:{}),...(project.kitchens?{kitchens:project.kitchens}:{}),...(project.views ? { views: project.views } : {}) }), [project]);
  const [history, setHistory] = useState<HistoryOf<HomeData>>(() => historyOf(initial));
  const [preview, setPreview] = useState<HomeData | null>(null);
  const [version, setVersion] = useState(project.version);
  const [savedKey, setSavedKey] = useState(() => homeKey(initial));
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState('');
  const [mode, setMode] = useState<Mode>('plan');
  const [tool, setTool] = useState<Tool>(Object.keys(project.elements).length||project.kitchens?.length ? 'select' : 'wall');
  const [variants, setVariants] = useState<Variants>(DEFAULT_VARIANTS);
  const [params, setParams] = useState<ToolParams>(() => ({ ...DEFAULT_PARAMS, wallHeight: project.level.height }));
  const [selection, setSelection] = useState<Selection>(null);
  const [toggles, setToggles] = useState({ snap: true, grid: true, dims: false, labels: true, cutaway: true, bright: true, open: false, clearances: false, ceiling: true, lights: false });
  const viewport = useRef<ViewportHandle>(null), [goTo, setGoTo] = useState<{ view: SavedView; serial: number } | null>(null), [viewsOpen, setViewsOpen] = useState(false), [exportOpen, setExportOpen] = useState(false), [pictureError, setPictureError] = useState('');
  const [viewCommand, setViewCommand] = useState<ViewCommand>({ kind: 'fit', serial: 0 });
  const [cursor, setCursor] = useState<CursorInfo>(null);
  const [walkStart, setWalkStart] = useState<Vec | null>(null);
  const [kitchen,setKitchen]=useState<{id?:string;bay?:string}|null>(null);
  const [projectOpen, setProjectOpen] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [placing, setPlacing] = useState<Placing>(null);
  const [storeyOpen, setStoreyOpen] = useState(false);
  const { unit, setUnit } = useMeasurementUnit();
  const [traceOpen, setTraceOpen] = useState(false), [traceAdding, setTraceAdding] = useState(false);
  // A picture whose size is not checked yet needs its panel first.
  const trace = useTrace(project.id, place => {
    setViewCommand(previous => ({ kind: 'fit', serial: previous.serial + 1 }));
    if (!place.check && !place.locked) { setTraceOpen(true); setTool('select'); }
  });

  const present = history.present, current = preview ?? present;
  const rooms = useMemo(() => detectRooms(current), [current]);
  const warnings = useMemo(() => layoutWarnings(current), [current]);
  const warned = useMemo(() => new Set(warnings.map(w => w.id)), [warnings]);
  const dirty = homeKey(present) !== savedKey;

  const commit = useCallback((next: HomeData) => setHistory(previous => pushHistory(previous, next, homeKey)), []);
  // The Wall tool follows the storey height, including after undo; its own Height box can still differ.
  const [levelSeen, setLevelSeen] = useState(present.level.height);
  if (levelSeen !== present.level.height) { setLevelSeen(present.level.height); setParams(previous => ({ ...previous, wallHeight: present.level.height })); }
  const undo = () => { setPreview(null); setHistory(previous => undoHistory(previous)); };
  const redo = () => { setPreview(null); setHistory(previous => redoHistory(previous)); };

  // ---------- autosave (debounced), with optimistic version checks against other tabs ----------
  const saving = useRef(false);
  const save = useCallback(async () => {
    if (saving.current) return;
    const data = present, key = homeKey(data);
    if (key === savedKey) return;
    saving.current = true;
    setSaveState('saving');
    const result = await saveHome(project.id, data, version);
    saving.current = false;
    if (result.ok && result.home) { setVersion(result.home.version); setSavedKey(key); setSaveError(''); setSaveState('saved'); }
    else { setSaveState('error'); setSaveError(result.ok ? 'The layout could not be saved.' : result.error); }
  }, [present, savedKey, project.id, version]);
  useEffect(() => {
    if (!dirty || saveState === 'error') return;
    const timer = window.setTimeout(() => { void save(); }, 600);
    return () => window.clearTimeout(timer);
  }, [dirty, save, saveState]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // ---------- tools ----------
  const chooseTool = (next: Tool) => { setTool(next); setPlacing(null); if (mode !== 'plan') setMode('plan'); if (next !== 'select') { setSelection(null); setTraceOpen(false); } };
  const chooseVariant = <K extends keyof Variants>(group: K, value: Variants[K]) => {
    setVariants(previous => ({ ...previous, [group]: value }));
    setParams(previous => {
      if (group === 'wall') return { ...previous, wallThickness: WALL_DEFAULTS[value as Variants['wall']].thickness };
      if (group === 'door') return { ...previous, doorWidth: DOOR_DEFAULTS[value as Variants['door']].width, doorHeight: DOOR_DEFAULTS[value as Variants['door']].height };
      if (group === 'window') { const d = WINDOW_DEFAULTS[value as Variants['window']]; return { ...previous, windowWidth: d.width, windowHeight: d.height, windowSill: d.sill }; }
      return previous;
    });
  };
  const selectedId = selection?.kind === 'element' ? selection.id : null;
  const remove = () => { if (!selectedId) return; commit(deleteElements(present, [selectedId])); setSelection(null); };
  const renameRoom = (key: string, patch: Partial<RoomMeta>) => {
    const room = rooms.find(item => item.key === key);
    if (!room) return;
    const meta = Object.fromEntries(Object.entries({ ...present.roomMeta[key], name: room.name, floor: room.floor, ...patch }).filter(([, value]) => value !== undefined)) as RoomMeta;
    commit({ ...present, roomMeta: { ...present.roomMeta, [key]: meta } });
  };
  const setViews = (views: SavedView[]) => { const { views: _old, ...rest } = present; void _old; commit(views.length ? { ...rest, views } : rest); };
  const addView = () => {
    const camera = viewport.current?.camera(), views = present.views ?? [];
    if (!camera) return;
    const names = new Set(views.map(v => v.name)); let n = views.length + 1; while (names.has(`View ${n}`)) n++;
    setViews([...views, { id: crypto.randomUUID(), name: `View ${n}`, ...camera }]);
  };
  const showView = (view: SavedView) => { setGoTo(previous => ({ view, serial: (previous?.serial ?? 0) + 1 })); setMode(view.mode === 'walk' ? 'walk' : '3d'); };
  const savePicture = async () => {
    const blob = await viewport.current?.picture();
    if (!blob) { setPictureError('The picture could not be made. Close other 3D tabs and try again.'); return; }
    setPictureError('');
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `${project.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'home'}-${mode}.png`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const view = (kind: ViewCommand['kind']) => setViewCommand(previous => ({ kind, serial: previous.serial + 1 }));
  const faces = useMemo(() => roomFaces(current, rooms), [current, rooms]);
  const [elevationFace, setElevationFace] = useState<Face | null>(null), [elevationForm, setElevationForm] = useState<ElevationForm>(null);
  /** Elevation of the selected wall/item's wall face, else the last one viewed, else the first room wall. */
  const enterElevation = () => {
    const fromSelection = selectedId ? faceOf(present, rooms, selectedId) : null;
    const face = fromSelection ?? elevationFace ?? faces[0] ?? null;
    if (!face) return;
    setElevationFace(face);
    setMode('elevation');
  };
  const enterWalk = (point?: Vec) => {
    if (!webgl) return;
    const room = selection?.kind === 'room' ? rooms.find(item => item.key === selection.key) : undefined;
    setGoTo(null);
    setWalkStart(point ?? room?.label ?? rooms[0]?.label ?? null);
    setMode('walk');
  };

  /** Furniture shortcuts: R rotate 90°, Ctrl+D duplicate, arrows nudge (Shift ×10), Shift+L lock. */
  function furnitureKey(event: ReactKeyboardEvent<HTMLElement>, key: string): boolean {
    const f = selectedId ? present.elements[selectedId] : undefined;
    if (f?.kind !== 'furniture' || mode === 'walk') return false;
    const apply = (next: typeof f) => { const result = updateElement(present, next); if (result !== present) commit(result); };
    if (key === 'l' && event.shiftKey) { event.preventDefault(); apply({ ...f, locked: !f.locked || undefined }); return true; }
    if (f.locked) return false;
    if (key === 'r') { event.preventDefault(); const { anchor: _wall, ...free } = f; void _wall; apply({ ...free, rotation: (f.rotation + 90) % 360 }); return true; }
    const arrows: Record<string, Vec> = { arrowleft: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 }, arrowup: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 } };
    if (arrows[key]) { event.preventDefault(); const step = event.shiftKey ? 100 : 10; apply(moveFurnitureTo(present, f, { x: f.x + arrows[key].x * step, y: f.y + arrows[key].y * step })); return true; }
    return false;
  }
  /** Ctrl+D: copy the selected item next to itself (along its wall when attached). */
  function duplicate() {
    const f = selectedId ? present.elements[selectedId] : undefined, item = f?.kind === 'furniture' ? catalogItem(f.product) : undefined;
    if (f?.kind !== 'furniture' || !item) return;
    const id = crypto.randomUUID(), base = { ...f, id, tag: nextTag(present, item.tagPrefix), locked: undefined };
    let copy = f.anchor ? withAnchor(present, base, { ...f.anchor, offset: f.anchor.offset + f.width + 100 }) : null;
    copy ??= { ...base, anchor: undefined, x: f.x + 300, y: f.y + 300 };
    commit(updateElement({ ...present, elements: { ...present.elements, [id]: copy } }, copy));
    setSelection({ kind: 'element', id });
  }

  function keyboard(event: ReactKeyboardEvent<HTMLElement>) {
    if (kitchen||isTyping(event.target)) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (mod && key === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
    if (mod && key === 'y') { event.preventDefault(); redo(); return; }
    if (mod && key === 's') { event.preventDefault(); void save(); return; }
    if (mod && key === 'd') { event.preventDefault(); duplicate(); return; }
    if (mod || event.altKey) return;
    if ((key === 'delete' || key === 'backspace') && selectedId) { event.preventDefault(); remove(); return; }
    if (furnitureKey(event, key)) return;
    if (key === 'escape') { if (placing) setPlacing(null); else if (storeyOpen && !selection) setStoreyOpen(false); else if (selection) setSelection(null); else if (tool !== 'select') setTool('select'); return; }
    if (key === 'f') { view('fit'); return; }
    if (key === 'o' && mode !== 'plan') { toggle('open'); return; }
    if (mode !== 'walk' && TOOL_KEYS[key]) { event.preventDefault(); chooseTool(TOOL_KEYS[key]); }
  }

  const selectedLabel = selection?.kind === 'room' ? rooms.find(room => room.key === selection.key)?.name ?? 'Room'
    : selectedId && current.elements[selectedId] ? elementLabel(current.elements[selectedId]) : null;
  const toggle = (key: keyof typeof toggles) => setToggles(previous => ({ ...previous, [key]: !previous[key] }));
  const field = (label: string, key: keyof ToolParams, min = 10) => <LengthBox label={label} mm={params[key]} unit={unit} min={min} onChange={value => setParams(previous => ({ ...previous, [key]: value }))} />;
  const spec = TOOLS.find(item => item.tool === tool)!;
  const variantLabel = spec.options?.find(option => option.value === variants[spec.group!])?.label ?? spec.label;
  const empty = !Object.keys(current.elements).length&&!current.kitchens?.length;

  return <section className="cad-workspace cad-home" aria-label={`${project.name} floor plan editor`} onKeyDown={keyboard}>
    <header className="cad-commandbar">
      <Link href="/projects" aria-label="All projects" title="All projects"><ArrowLeft size={18} /><span className="cad-brand">CutPlan <b>Studio</b></span></Link>
      <span className="cad-separator" />
      <h1 title={project.name}>{project.name}</h1>
      <span className="cad-save-state" role="status"><Check size={14} />{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : dirty ? 'Unsaved changes' : 'Saved on this browser'}</span>
      <div className="cad-command-actions">
        <button type="button" title="Kitchen" aria-label="Kitchen" onClick={()=>{setSelection(null);setKitchen({id:present.kitchens?.[0]?.id});}}>Kitchen</button>
        <ThemeToggle />
        <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.past.length} onClick={undo}><Undo2 size={18} /><span>Undo</span></button>
        <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!history.future.length} onClick={redo}><Redo2 size={18} /><span>Redo</span></button>
        <button type="button" className="cad-primary" title="Save now (Ctrl+S)" disabled={!dirty || saveState === 'saving'} onClick={() => { setSaveState('unsaved'); void save(); }}><Save size={17} /><span>{saveState === 'saving' ? 'Saving…' : 'Save'}</span></button>
        <button type="button" aria-label="Export 3D model" title="Export 3D model" onClick={() => setExportOpen(true)}><Download size={19} /></button>
        <button type="button" aria-label="Project" title="Project" onClick={() => setProjectOpen(true)}><FolderOpen size={19} /></button>
      </div>
    </header>
    <div className="cad-stage">
      <div className={`cad-canvas cad-mode-${mode}`} aria-label="Home canvas">
        <ToolRail tool={mode === 'plan' ? tool : 'select'} variants={variants} onTool={chooseTool} onVariant={chooseVariant} onDelete={remove} canDelete={Boolean(selectedId)} />
        <nav className="cad-rail cad-right" aria-label="View options">
          {mode === 'plan' ? <>
            <RailToggle label="Snap" icon={Magnet} pressed={toggles.snap} onClick={() => toggle('snap')} />
            <RailToggle label="Grid" icon={Grid3x3} pressed={toggles.grid} onClick={() => toggle('grid')} />
            <RailToggle label="Wall dimensions" icon={RulerDimensionLine} pressed={toggles.dims} onClick={() => toggle('dims')} />
            <RailToggle label="Room labels" icon={Tag} pressed={toggles.labels} onClick={() => toggle('labels')} />
            <RailToggle label="Clearances (walking space)" icon={Footprints} pressed={toggles.clearances} onClick={() => toggle('clearances')} />
            <RailToggle label="Trace a picture" icon={ImageIcon} pressed={traceOpen && !selection} onClick={() => { const show = !traceOpen || Boolean(selection); setTraceOpen(show); setStoreyOpen(false); setSelection(null); trace.choose('move'); if (show) setTool('select'); }} />
            <RailToggle label="Storey height and slab" icon={Layers2} pressed={storeyOpen && !selection} onClick={() => { setTraceOpen(false); setStoreyOpen(!storeyOpen || Boolean(selection)); setSelection(null); }} />
          </> : mode === 'elevation' ? null : <>
            <RailToggle label="Open doors and windows" icon={DoorOpen} pressed={toggles.open} onClick={() => toggle('open')} shortcut="O" />
            {mode === '3d' && <RailToggle label="Cut-away walls" icon={Scissors} pressed={toggles.cutaway} onClick={() => toggle('cutaway')} />}
            <RailToggle label="Bright lighting" icon={Sun} pressed={toggles.bright} onClick={() => toggle('bright')} />
            <RailToggle label="Room lights" icon={Lamp} pressed={toggles.lights} onClick={() => toggle('lights')} />
            {mode === 'walk' && <RailToggle label="Ceiling" icon={PanelTop} pressed={toggles.ceiling} onClick={() => toggle('ceiling')} />}
            <RailToggle label="Saved views" icon={Bookmark} pressed={viewsOpen && !selection} onClick={() => { setViewsOpen(!viewsOpen || Boolean(selection)); setSelection(null); }} />
            <button className="cad-tool" type="button" aria-label="Save picture" onClick={() => void savePicture()}><Camera size={18} aria-hidden="true" /><span className="cad-tool-tip" aria-hidden="true">Save picture</span></button>
          </>}
        </nav>
        <div className="cad-mode" role="group" aria-label="View mode">
          {(['plan', 'elevation', '3d', 'walk'] as const).map(value => <button type="button" key={value} disabled={(value === '3d' || value === 'walk') && !webgl} aria-pressed={mode === value} onClick={() => value === 'walk' ? enterWalk() : value === 'elevation' ? enterElevation() : (setGoTo(null), setMode(value))}>{value === 'plan' ? 'Plan' : value === 'elevation' ? 'Elevation' : value === '3d' ? '3D' : 'Walk'}</button>)}
        </div>
        {mode === 'plan' && tool !== 'select' && tool !== 'pan' && tool !== 'furniture' && <div className="cad-options" role="group" aria-label={`${spec.label} options`}>
          <strong>{variantLabel}</strong>
          {tool === 'wall' && <>{field('Thickness', 'wallThickness', 20)}{field('Height', 'wallHeight', 100)}</>}
          {tool === 'door' && <>{field('Width', 'doorWidth', 300)}{field('Height', 'doorHeight', 300)}</>}
          {tool === 'window' && <>{field('Width', 'windowWidth', 150)}{field('Height', 'windowHeight', 100)}{field('Sill', 'windowSill', 0)}</>}
          {tool === 'column' && <>{field(variants.column === 'round' ? 'Diameter' : 'Width', 'columnWidth', 50)}{variants.column === 'rect' && field('Depth', 'columnDepth', 50)}</>}
          {tool === 'beam' && <>{field('Width', 'beamWidth', 50)}{field('Depth', 'beamDepth', 50)}</>}
          {tool === 'balcony' && <>{field('Width', 'balconyWidth', 600)}{field('Projection', 'balconyProjection', 300)}</>}
          {tool === 'measure' && <span>Distances use {UNIT_LABELS[unit].toLowerCase()}.</span>}
          <span>{UNIT_SHORT[unit]}</span>
        </div>}
        {mode === 'plan' ? <HomePlan onKitchen={(id,bay)=>{setSelection(null);setKitchen({id,bay});}} home={current} rooms={rooms} tool={tool} variants={variants} params={params} selection={selection}
          showGrid={toggles.grid} showDims={toggles.dims} showLabels={toggles.labels} snapOn={toggles.snap} unit={unit} viewCommand={viewCommand}
          warned={warned} showClearances={toggles.clearances} trace={trace.picture && trace.place ? { url: trace.url, picture: trace.picture, place: trace.place, mode: traceOpen && !selection ? trace.mode : null, points: trace.points, thickness: trace.thickness, onPoint: trace.onPoint, onPlace: trace.change } : null} placing={tool === 'furniture' ? placing : null} onPlaced={id => { setPlacing(null); setTool('select'); setSelection({ kind: 'element', id }); }}
          onSelect={setSelection} onCommit={commit} onPreview={setPreview} onCursor={setCursor}
          onEnterRoom={point => enterWalk(point)} onCancel={() => { if (placing) setPlacing(null); else if (selection) setSelection(null); else setTool('select'); }} />
          : mode === 'elevation' && elevationFace ? <HomeElevation form={elevationForm} onForm={setElevationForm} home={current} face={elevationFace} faces={faces} selectedId={selectedId} unit={unit} onFace={setElevationFace} onSelect={id => setSelection(id ? { kind: 'element', id } : null)} onCommit={commit} onPreview={setPreview} />
          : <HomeViewport home={current} rooms={rooms} mode={mode === 'walk' ? 'walk' : 'orbit'} cutaway={toggles.cutaway} bright={toggles.bright} ceiling={toggles.ceiling} lights={toggles.lights} handle={viewport} goTo={goTo} openAll={toggles.open} selectedId={selectedId} walkStart={walkStart} viewCommand={viewCommand}
            onSelect={id => setSelection(!id || id.startsWith('kitchen:') ? null : id.startsWith('room:') ? { kind: 'room', key: id.slice(5) } : { kind: 'element', id })} onUnavailable={() => { setWebgl(false); setMode('plan'); }} />}
        {mode === 'plan' && empty && !trace.picture && <p className="cad-center pointer-events-none" role="status">An empty floor. Press <b>W</b> or choose the Wall tool, then click to place corners.</p>}
        {mode === 'plan' && tool === 'furniture' && <HomeCatalog onCustom={faces.length ? () => { setPlacing(null); setTool('select'); setElevationForm('custom'); enterElevation(); } : undefined} onKitchen={()=>{chooseTool('select');setKitchen({id:present.kitchens?.[0]?.id});}} placing={placing} onPick={(product, preset) => setPlacing({ product, preset })} onClose={() => { setPlacing(null); setTool('select'); }} />}
        {mode === 'plan' && !(traceOpen && !selection) && <p className="home-hint">{HINTS[tool]}</p>}
        {mode === 'plan' && trace.place && !trace.place.scale && !trace.place.hidden && tool !== 'select' && tool !== 'pan' && <p role="status" className="home-notice">The picture behind the plan has no size yet, so walls drawn on it will be wrong. Open Trace a picture and set its size.</p>}
        {mode === 'elevation' && <p className="home-hint">Drag an item to slide it along the wall (and up, for wall-hung units) · drag its side or top handles to resize · Custom cabinet makes one of any size · Fill this wall adds equal modules.</p>}
        {mode === '3d' && <p className="home-hint">Drag to orbit · right-drag to pan · scroll to zoom · double-click a door or window to open or close it.</p>}
        {pictureError && (mode === '3d' || mode === 'walk') && <p role="alert" className="home-notice">{pictureError}</p>}
        {mode === 'walk' && <p className="home-hint">Drag to look around · W A S D or arrow keys to move · click a door or window to open or close it · O opens or closes everything.</p>}
        <div className="cad-zoom"><button type="button" aria-label="Zoom out" onClick={() => view('out')}><ZoomOut size={18} /></button><button type="button" aria-label="Fit plan" title="Fit (F)" onClick={() => view('fit')}><Expand size={18} /></button><button type="button" aria-label="Zoom in" onClick={() => view('in')}><ZoomIn size={18} /></button></div>
      </div>
    </div>
    <footer className="cad-status">
      <button type="button" onClick={() => saveState === 'error' && setProjectOpen(true)}>{saveError || (selectedLabel ? `Selected: ${selectedLabel}` : `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} · ${formatArea(totalArea(rooms), unit)} clear floor area`)}</button>
      {warnings.length > 0 && <button type="button" className="home-warning-count" title={warnings.map(w => w.message).join('\n')} onClick={() => {
        // Cycle through warned items.
        const ids = [...warned], next = ids[(ids.indexOf(selectedId ?? '') + 1) % ids.length];
        setSelection({ kind: 'element', id: next });
      }}><TriangleAlert size={13} />{warnings.length} layout {warnings.length === 1 ? 'warning' : 'warnings'}</button>}
      {cursor && mode === 'plan' && <span>X {formatMeasurement(Math.round(cursor.point.x), unit)} · Y {formatMeasurement(Math.round(cursor.point.y), unit)} · {SNAP_LABELS[cursor.snap]}</span>}
      <label className="cad-size home-unit"><span className="sr-only">Units</span><select aria-label="Units" value={unit} onChange={event => setUnit(event.target.value as MeasurementUnit)}><UnitOptions /></select><span aria-hidden="true">· Browser only</span></label>
    </footer>
    {!selection && traceOpen && !kitchen && mode === 'plan' && <TracePanel trace={trace} unit={unit} onAdd={() => setTraceAdding(true)} onClose={() => { setTraceOpen(false); trace.choose('move'); }} />}
    {!selection && viewsOpen && !kitchen && (mode === '3d' || mode === 'walk') && <ViewsPanel views={present.views ?? []} onAdd={addView} onShow={showView} onChange={setViews} onClose={() => setViewsOpen(false)} />}
    {traceAdding && <TraceDialog onAdd={trace.add} onClose={() => setTraceAdding(false)} />}
    {!selection && storeyOpen && !traceOpen && !kitchen && mode === 'plan' && <EditorDialog docked title="Storey" onClose={() => setStoreyOpen(false)}>
      <HomeInspector home={present} rooms={rooms} selection={null} unit={unit} onCommit={commit} onRename={renameRoom} />
    </EditorDialog>}
    {selection && <EditorDialog docked title={selectedLabel ?? 'Properties'} onClose={() => setSelection(null)}>
      <HomeInspector key={selection.kind === 'room' ? selection.key : selection.id} home={present} rooms={rooms} selection={selection} unit={unit} onCommit={commit} onRename={renameRoom} />
    </EditorDialog>}
    {kitchen&&<KitchenEditor key={kitchen.id??'new'} home={present} initialId={kitchen.id} initialBay={kitchen.bay}
      onSwitch={id=>setKitchen({id})} onClose={()=>setKitchen(null)}
      onApply={kitchens=>{commit({...present,kitchens});setKitchen(null);chooseTool('select');setSelection(null);view('fit');}}/>}
    {exportOpen && <HomeExportDialog home={present} name={project.name} onClose={() => setExportOpen(false)} />}
    {projectOpen && <ProjectDialog project={project} version={version} saveError={saveError} data={present} onClose={() => setProjectOpen(false)} />}
  </section>;
}

function ProjectDialog({ project, version, saveError, data, onClose }: { project: HomeProject; version: number; saveError: string; data: HomeData; onClose: () => void }) {
  const [name, setName] = useState(project.name);
  const [message, setMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const router = useRouter();
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ name: project.name, ...data }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = `${project.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'home'}-layout.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <EditorDialog title="Project" onClose={onClose}>
    <form className="home-inspector" onSubmit={async event => { event.preventDefault(); const result = await renameHome(project.id, name, version); setMessage(result.ok ? 'Renamed. Reopen the project to see the new name in the header.' : result.error); }}>
      <p className="cad-help">Home layouts are saved on this browser only. There is no account copy yet.</p>
      {saveError && <p role="alert" className="cad-error">{saveError}</p>}
      <fieldset className="cad-fields"><label>Project name<input value={name} maxLength={120} onChange={event => setName(event.target.value)} /></label></fieldset>
      {message && <p role="status" className="cad-help">{message}</p>}
      <div className="cad-dialog-actions">
        <button type="button" onClick={download}>Download layout</button>
        {saveError && <button type="button" onClick={() => window.location.reload()}>Reload latest</button>}
        <button type="submit" className="cad-primary" disabled={!name.trim() || name.trim() === project.name}>Rename</button>
      </div>
      <div className="cad-dialog-actions">
        {!confirmDelete ? <button type="button" onClick={() => setConfirmDelete(true)}>Delete home…</button>
          : <><span className="cad-error">Delete permanently from this browser?</span><button type="button" className="btn btn-danger" onClick={async () => { const result = await deleteHome(project.id, version); if (result.ok) router.push('/projects'); else setMessage(result.error); }}>Delete</button></>}
      </div>
    </form>
  </EditorDialog>;
}

/** Compact length entry for the tool options strip: accepts the display unit or an explicit suffix (e.g. 90cm, 3' 6"). */
function LengthBox({ label, mm, unit, min, onChange }: { label: string; mm: number; unit: MeasurementUnit; min: number; onChange: (mm: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? mm : parseLength(draft, unit), invalid = draft !== null && !(parsed >= min);
  const commit = () => { if (draft !== null && parsed >= min) onChange(Math.round(parsed * 1000) / 1000); setDraft(null); };
  return <label>{label}<input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} aria-label={`${label} (${UNIT_SHORT[unit]})`} aria-invalid={invalid} value={draft ?? lengthText(mm, unit)}
    onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } if (event.key === 'Escape') setDraft(null); }} /></label>;
}

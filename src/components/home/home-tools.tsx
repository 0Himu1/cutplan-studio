'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import { AppWindow, BrickWall, Circle, DoorOpen, Fence, Hand, MousePointer2, RectangleHorizontal, Ruler, Sofa, Square, Trash2, Wind } from 'lucide-react';
import { DOOR_LABELS, RAILING_LABELS, WALL_LABELS, WINDOW_LABELS, type ColumnShape, type DoorType, type RailingType, type WallRole, type WindowType } from '@/lib/home/model';

export type Tool = 'select' | 'pan' | 'wall' | 'door' | 'window' | 'column' | 'beam' | 'balcony' | 'furniture' | 'measure';
export type Variants = { wall: WallRole; door: DoorType; window: WindowType; column: ColumnShape; balcony: RailingType };
export const DEFAULT_VARIANTS: Variants = { wall: 'exterior', door: 'swing', window: 'casement', column: 'rect', balcony: 'glass' };

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>;
type Option<V extends string> = { value: V; label: string; icon: Icon };
type ToolSpec = { tool: Tool; label: string; key: string; icon: Icon; options?: Option<string>[]; group?: keyof Variants };

const COLUMN_LABELS: Record<ColumnShape, string> = { rect: 'Rectangular column', round: 'Round column' };

/** Left rail, in AutoCAD/Photoshop order: selection, navigation, then drawing tools. */
export const TOOLS: ToolSpec[] = [
  { tool: 'select', label: 'Select and move', key: 'V', icon: MousePointer2 },
  { tool: 'pan', label: 'Pan', key: 'H', icon: Hand },
  { tool: 'wall', label: 'Wall', key: 'W', icon: BrickWall, group: 'wall', options: (Object.keys(WALL_LABELS) as WallRole[]).map(value => ({ value, label: WALL_LABELS[value], icon: BrickWall })) },
  { tool: 'door', label: 'Door', key: 'D', icon: DoorOpen, group: 'door', options: (Object.keys(DOOR_LABELS) as DoorType[]).map(value => ({ value, label: value === 'double-swing' ? 'Double swing (main entrance)' : value === 'sliding' ? 'Sliding (balcony)' : DOOR_LABELS[value], icon: DoorOpen })) },
  { tool: 'window', label: 'Window', key: 'N', icon: AppWindow, group: 'window', options: (Object.keys(WINDOW_LABELS) as WindowType[]).map(value => ({ value, label: value === 'vent' ? 'Vent (bathroom)' : WINDOW_LABELS[value], icon: value === 'vent' ? Wind : AppWindow })) },
  { tool: 'column', label: 'Column', key: 'C', icon: Square, group: 'column', options: (['rect', 'round'] as ColumnShape[]).map(value => ({ value, label: COLUMN_LABELS[value], icon: value === 'round' ? Circle : Square })) },
  { tool: 'beam', label: 'Beam', key: 'B', icon: RectangleHorizontal },
  { tool: 'balcony', label: 'Balcony', key: 'L', icon: Fence, group: 'balcony', options: (Object.keys(RAILING_LABELS) as RailingType[]).map(value => ({ value, label: `Balcony · ${RAILING_LABELS[value].toLowerCase()}`, icon: Fence })) },
  { tool: 'furniture', label: 'Furniture', key: 'A', icon: Sofa },
  { tool: 'measure', label: 'Measure', key: 'M', icon: Ruler },
];

export const TOOL_KEYS: Record<string, Tool> = Object.fromEntries(TOOLS.map(spec => [spec.key.toLowerCase(), spec.tool]));

/** Label for the rail button: the last variant used stays on the button, like Photoshop's grouped tools. */
function activeLabel(spec: ToolSpec, variants: Variants) {
  if (!spec.group || !spec.options) return spec.label;
  return spec.options.find(option => option.value === variants[spec.group!])?.label ?? spec.label;
}

export function ToolRail({ tool, variants, onTool, onVariant, onDelete, canDelete }: {
  tool: Tool; variants: Variants;
  onTool: (tool: Tool) => void;
  onVariant: <K extends keyof Variants>(group: K, value: Variants[K]) => void;
  onDelete: () => void; canDelete: boolean;
}) {
  const [flyout, setFlyout] = useState<Tool | null>(null);
  const press = useRef<number | null>(null);
  const rail = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!flyout) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !rail.current?.contains(event.target as Node)) setFlyout(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close); };
  }, [flyout]);

  const clearPress = () => { if (press.current !== null) window.clearTimeout(press.current); press.current = null; };

  return <nav ref={rail} className="cad-rail cad-left" aria-label="Floor plan tools">
    {TOOLS.map(spec => {
      const label = activeLabel(spec, variants), Icon = spec.options?.find(option => option.value === variants[spec.group!])?.icon ?? spec.icon;
      return <div key={spec.tool} className="cad-tool-group">
        <button
          type="button"
          className={`cad-tool ${spec.options ? 'cad-has-variants' : ''}`}
          aria-label={label}
          aria-pressed={tool === spec.tool}
          aria-keyshortcuts={spec.key}
          aria-haspopup={spec.options ? 'menu' : undefined}
          aria-expanded={spec.options ? flyout === spec.tool : undefined}
          onClick={() => { if (flyout === spec.tool) return; onTool(spec.tool); }}
          onContextMenu={event => { if (!spec.options) return; event.preventDefault(); event.stopPropagation(); setFlyout(spec.tool); }}
          onPointerDown={event => { if (!spec.options || event.button !== 0) return; clearPress(); press.current = window.setTimeout(() => setFlyout(spec.tool), 450); }}
          onPointerUp={clearPress}
          onPointerLeave={clearPress}
          onKeyDown={event => { if (spec.options && (event.key === 'ArrowRight' || (event.altKey && event.key === 'ArrowDown'))) { event.preventDefault(); setFlyout(spec.tool); } }}
        >
          <Icon size={18} aria-hidden="true" />
          <span className="cad-tool-tip" aria-hidden="true">{label}<kbd>{spec.key}</kbd>{spec.options && <kbd>Hold for more</kbd>}</span>
        </button>
        {flyout === spec.tool && spec.options && <div className="cad-flyout" role="menu" aria-label={`${spec.label} types`}>
          <span className="cad-flyout-title">{spec.label}</span>
          {spec.options.map((option, index) => {
            const OptionIcon = option.icon;
            return <button key={option.value} type="button" role="menuitemradio" aria-checked={variants[spec.group!] === option.value} autoFocus={variants[spec.group!] === option.value || (index === 0 && !spec.options!.some(o => o.value === variants[spec.group!]))}
              onClick={() => { onVariant(spec.group!, option.value as never); onTool(spec.tool); setFlyout(null); }}>
              <OptionIcon size={16} aria-hidden="true" />{option.label}{index === 0 && <kbd>{spec.key}</kbd>}
            </button>;
          })}
        </div>}
      </div>;
    })}
    <div className="cad-tool-group">
      <button type="button" className="cad-tool" aria-label="Delete selection" aria-pressed={false} aria-keyshortcuts="Delete" disabled={!canDelete} onClick={onDelete}>
        <Trash2 size={18} aria-hidden="true" /><span className="cad-tool-tip" aria-hidden="true">Delete selection<kbd>Del</kbd></span>
      </button>
    </div>
  </nav>;
}

/** Right rail toggle button, identical to the cabinet editor's rail buttons. */
export function RailToggle({ label, icon: Icon, pressed, onClick, shortcut }: { label: string; icon: Icon; pressed: boolean; onClick: () => void; shortcut?: string }) {
  return <button className="cad-tool" type="button" aria-label={label} aria-pressed={pressed} aria-keyshortcuts={shortcut} onClick={onClick}>
    <Icon size={18} aria-hidden="true" /><span className="cad-tool-tip" aria-hidden="true">{label}{shortcut && <kbd>{shortcut}</kbd>}</span>
  </button>;
}

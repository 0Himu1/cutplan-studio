'use client';
import {EditorDialog} from '../editor-dialog';
import styles from './cabinet-studio.module.css';

/** The first-use tips are shown once per browser. */
const TIPS_KEY='cutplan.editor.tips';
export function tipsSeen(){try{return localStorage.getItem(TIPS_KEY)==='seen';}catch{return true;}}
export function rememberTips(){try{localStorage.setItem(TIPS_KEY,'seen');}catch{/* the tips may show again next time */}}

const KEYS:[string,string][]=[
  ['Tab, then Enter','Choose a part tool, a space or a part. After choosing a part, Tab moves through its settings.'],
  ['Shift + Enter','Add another part of the same kind to the selection.'],
  ['Esc','Finish placing, or close what is open.'],
  ['Delete','Remove the selected parts.'],
  ['Arrow keys','Turn the 3D view, or move a section cut by 10 mm (100 mm with Shift).'],
  ['+, − and 0','Zoom in, zoom out and fit the 3D view.'],
  ['Ctrl + Z','Undo.'],['Ctrl + Shift + Z','Redo.'],['Ctrl + S','Save the design.'],
];
export function StudioHelp({touch,onClose}:{touch:boolean;onClose:()=>void}){
  const steps=touch
    ?['Tap a part tool, then tap each space that needs one. Tap the tool again when you are done.','Tap a part to change its count, size or contents. View, then Select several, edits a group.','Tap any size number to type an exact size.','Drag to turn the cabinet. Pinch to zoom, and move two fingers to slide it.','Press and hold a door or drawer, or select it and tap Open, to look inside.']
    :['Click a part tool, then click each space that needs one. Press Esc when you are done.','Click a part to change its count, size or contents. Hold Shift to choose several.','Click any size number to type an exact size.','Drag to turn the cabinet, scroll to zoom, and drag with the middle button to slide it.','Right-click a door or drawer to open just that one.'];
  return <EditorDialog title="How this editor works" onClose={onClose}><div className={styles.guide}>
    <ol>{steps.map(step=><li key={step}>{step}</li>)}</ol>
    <h3>Keyboard</h3><dl>{KEYS.map(([keys,use])=><div key={keys}><dt>{keys}</dt><dd>{use}</dd></div>)}</dl>
  </div></EditorDialog>;
}

import type {ButtonHTMLAttributes} from 'react';

export type ButtonKind='main'|'other'|'danger'|'quiet';
export type ButtonSize='normal'|'small';

/** Class names for the one shared button look, for links as well as buttons. Styles are in globals.css. */
export function buttonClass(kind:ButtonKind='other',size:ButtonSize='normal',extra=''){
 return ['btn',kind!=='other'&&`btn-${kind}`,size==='small'&&'btn-small',extra].filter(Boolean).join(' ');
}

/** `icon` makes a square button; give it an aria-label. Use aria-pressed for a selected button. */
export function Button({kind,size,icon=false,className='',type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{kind?:ButtonKind;size?:ButtonSize;icon?:boolean}){
 return <button type={type} className={buttonClass(kind,size,[icon&&'btn-icon',className].filter(Boolean).join(' '))} {...props}/>;
}

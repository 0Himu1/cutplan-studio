'use client';

import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Trash2 } from 'lucide-react';
import { MAX_NAME_LENGTH, type GuestDraft } from '@/lib/guest-drafts/model';
import { deleteDraft, renameDraft } from '@/lib/guest-drafts/store';
import { ConfirmAction } from './confirm-action';

function RenameForm({ draft, onDone }: { draft: GuestDraft; onDone: () => void }) {
  const [name, setName] = useState(draft.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffectFocus(input);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const result = await renameDraft(draft.id, name, draft.version);
    if (result.ok) onDone();
    else { setError(result.error); setPending(false); input.current?.focus(); }
  }
  return <form className="rename-form name-field pt-[18px] pr-5 pb-[22px] pl-5 [border-top:1px_solid_var(--border)] [&_.form-actions]:mt-4" onSubmit={submit} noValidate>
    <label htmlFor={`rename-${draft.id}`}>Project name</label>
    <input ref={input} id={`rename-${draft.id}`} name="projectName" value={name} onChange={event => setName(event.target.value)} maxLength={MAX_NAME_LENGTH} autoComplete="off" className="field" aria-invalid={Boolean(error)} aria-describedby={error ? `rename-error-${draft.id}` : undefined} />
    {error && <p id={`rename-error-${draft.id}`} className="form-error text-danger-ink text-[length:13px] mt-[10px] wrap-anywhere" role="alert">{error}</p>}
    <div className="form-actions flex justify-end flex-wrap gap-[10px] mt-6"><button type="button" className="btn" onClick={onDone} disabled={pending}>Cancel</button><button type="submit" className="btn btn-main" disabled={pending}>{pending ? 'Saving…' : 'Save name'}</button></div>
  </form>;
}

function useEffectFocus(input: RefObject<HTMLInputElement | null>) {
  useEffect(() => { input.current?.focus(); input.current?.select(); }, [input]);
}

export function ProjectActions({ draft, detail = false }: { draft: GuestDraft; detail?: boolean }) {
  const router = useRouter();
  const [renaming, setRenaming] = useState<GuestDraft | null>(null);
  const [deleting, setDeleting] = useState<GuestDraft | null>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  function finishRename() { setRenaming(null); requestAnimationFrame(() => renameButton.current?.focus()); }
  return <div className="project-actions-area min-w-0">
    <div className="project-actions flex items-center gap-3"><button ref={renameButton} className="btn btn-quiet" type="button" aria-label={`Rename ${draft.name}`} onClick={() => setRenaming({ ...draft })} disabled={Boolean(renaming)}><Pencil size={14} aria-hidden="true" />Rename</button><button className="btn btn-quiet btn-delete" type="button" aria-label={`Delete ${draft.name}`} onClick={() => setDeleting({ ...draft })} disabled={Boolean(renaming)}><Trash2 size={14} aria-hidden="true" />Delete</button></div>
    {renaming && <RenameForm draft={renaming} onDone={finishRename} />}
    {deleting && <ConfirmAction title="Delete this draft?" description={`“${deleting.name}” will be removed from this browser. This cannot be undone.`} confirmLabel="Delete draft" onCancel={() => setDeleting(null)} onConfirm={async () => { const result = await deleteDraft(deleting.id, deleting.version); if (result.ok && detail) router.push('/projects'); return result; }} />}
  </div>;
}

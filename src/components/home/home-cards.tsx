'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { HomeProject } from '@/lib/home/model';
import { deleteHome, useHomes } from '@/lib/home/store';
import { homeBounds, walls, wallOutline } from '@/lib/home/geometry';
import { detectRooms, totalArea } from '@/lib/home/rooms';
import { formatArea } from '@/lib/measurement';
import { useMeasurementUnit } from '@/components/measurement/unit-provider';
import { ConfirmAction } from '@/components/drafts/confirm-action';

const card = 'project-card min-w-0 [border:1px_solid_var(--border)] rounded-[12px] overflow-clip';
const grid = 'project-grid grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[22px] items-start [@media(width<=540px)]:grid-cols-[1fr] [@media(540px<width<=1100px)]:grid-cols-[repeat(2,minmax(0,1fr))]';
const note = 'local-note text-muted text-[length:12px] leading-[1.7]';

/** Small poché plan used on project cards. */
export function HomeThumbnail({ home }: { home: HomeProject }) {
  const bounds = homeBounds(home);
  if (!bounds) return <svg viewBox="0 0 230 150" className="h-[150px] w-full max-w-[230px] mx-auto text-diagram" aria-hidden="true"><rect x="40" y="25" width="150" height="100" rx="2" fill="none" stroke="currentColor" strokeDasharray="4 4" /><path d="M115 65v20M105 75h20" stroke="currentColor" /></svg>;
  const pad = 600, w = bounds.max.x - bounds.min.x + pad * 2, h = bounds.max.y - bounds.min.y + pad * 2;
  return <svg viewBox={`${bounds.min.x - pad} ${bounds.min.y - pad} ${w} ${h}`} className="h-[150px] w-full max-w-[230px] mx-auto text-ink" aria-hidden="true">
    {detectRooms(home).map(room => <polygon key={room.key} points={room.inner.map(p => `${p.x},${p.y}`).join(' ')} fill="var(--accent-soft)" />)}
    {walls(home).map(wall => <polygon key={wall.id} points={wallOutline(home, wall).map(p => `${p.x},${p.y}`).join(' ')} fill="currentColor" />)}
  </svg>;
}

export function HomeCard({ home }: { home: HomeProject }) {
  const [deleting, setDeleting] = useState(false);
  const { unit } = useMeasurementUnit();
  const rooms = detectRooms(home);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(home.updatedAt));
  return <article className={card} aria-labelledby={`home-${home.id}`}>
    <Link href={`/projects/home/${home.id}`} className="project-card-link block [&:focus-visible]:[outline-offset:-4px]" aria-label={`Open ${home.name}`}>
      <div className="bg-surface pt-3 pr-6 pb-[18px] pl-6 text-center"><HomeThumbnail home={home} /><span className="block text-muted text-[length:12px]">Floor plan</span></div>
      <div className="pt-5 pr-5 pb-0 pl-5">
        <h3 id={`home-${home.id}`} className="text-[length:16px] font-[550] wrap-anywhere leading-[1.45]">{home.name}</h3>
        <p className="text-[length:12px] text-muted mt-[7px] mb-3">Home<span aria-hidden="true"> / </span>{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}{rooms.length > 0 && ` · ${formatArea(totalArea(rooms), unit)}`}</p>
        <time className="text-[length:12px] text-muted tabular-nums" dateTime={home.updatedAt}>Edited {date}</time>
      </div>
    </Link>
    <div className="flex justify-end pt-3 pr-3 pb-[10px] pl-3">
      <button type="button" className="inline-flex items-center gap-2 min-h-10 px-3 rounded-[7px] text-[length:12px] text-muted [&:hover]:text-danger-ink [&:hover]:bg-elevated" onClick={() => setDeleting(true)}><Trash2 size={15} aria-hidden="true" />Delete</button>
    </div>
    {deleting && <ConfirmAction title={`Delete ${home.name}?`} description="This permanently removes this home layout from this browser. It has no account copy." confirmLabel="Delete home" onConfirm={async () => { const result = await deleteHome(home.id, home.version); return result.ok ? { ok: true } : result; }} onCancel={() => setDeleting(false)} />}
  </article>;
}

/** Homes section for the projects page (`limit` for the landing page preview). */
export function HomeProjects({ limit, heading = 'Homes' }: { limit?: number; heading?: string }) {
  const state = useHomes();
  if (state.status === 'loading') return <p role="status" className={note}>Loading homes…</p>;
  if (state.status !== 'ready') return <p role="alert" className={note}>{state.status === 'newer-version' ? 'Saved homes need a newer version of the app.' : state.status === 'unavailable' ? 'Browser storage is unavailable, so homes cannot be shown.' : 'Saved homes could not be read. The data has been left untouched.'}</p>;
  const homes = limit ? state.homes.slice(0, limit) : state.homes;
  return <section aria-labelledby="homes-title" className="mb-12">
    <h2 id="homes-title" className="mb-5 text-[length:15px] font-[550] tracking-[-.02em]">{heading}</h2>
    {homes.length ? <><div className={grid}>{homes.map(home => <HomeCard key={home.id} home={home} />)}</div><p className={`${note} mt-4`}>Saved on this browser only. Home layouts are not backed up to an account yet.</p></>
      : <div className="[border:1px_dashed_var(--border)] rounded-[10px] pt-[25px] pr-7 pb-[25px] pl-7"><h3 className="text-[length:13px] font-[500]">Start with the floor plan.</h3><p className="text-[length:12px] mt-1 text-muted">Draw walls, doors and windows, then furnish each room.</p><Link className="inline-flex mt-4 min-h-[30px] items-center text-[length:12px] font-[550] text-accent-ink [&:hover]:underline" href="/projects/new">Create a home</Link></div>}
  </section>;
}

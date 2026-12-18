'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useHomes } from '@/lib/home/store';
import { HomeEditor } from './home-editor';

const page = 'page-content max-w-330 mx-auto w-full pt-12 px-12 pb-8 [@media(width<=760px)]:pt-[30px] [@media(width<=760px)]:px-5';

export function HomeDetail({ id }: { id: string }) {
  const state = useHomes();
  const home = state.homes.find(item => item.id === id);
  // Keyed by id only: saving bumps the stored version without remounting the editor.
  if (state.status === 'ready' && home) return <HomeEditor key={home.id} project={home} />;
  return <div className={page}>
    <Link className="inline-flex items-center gap-2 min-h-11 mb-5 text-muted text-[length:12px] [&:hover]:text-accent-ink" href="/projects"><ArrowLeft size={16} aria-hidden="true" />All projects</Link>
    {state.status === 'loading' ? <p role="status" className="text-muted text-[length:12px]">Loading home…</p>
      : state.status === 'ready' ? <><h1 className="text-[length:24px] font-[550]">This home is not on this browser.</h1><p className="text-muted text-[length:13px] mt-2">Home layouts are saved per browser. It may have been deleted or created elsewhere.</p></>
        : <><h1 className="text-[length:24px] font-[550]">Saved homes could not be read.</h1><p className="text-muted text-[length:13px] mt-2">{state.status === 'unavailable' ? 'Allow site storage in your browser, then reload.' : state.status === 'newer-version' ? 'These homes were saved by a newer version of the app.' : 'The stored data has been left untouched.'}</p></>}
  </div>;
}

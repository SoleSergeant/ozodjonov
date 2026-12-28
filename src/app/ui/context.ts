import { createContext, useContext } from 'react';
import type { Store } from '../vault/store';
import type { Entry } from '../money/types';
import type { Wish } from '../../lib/wishes';

export type Go = (to: string) => void;
export type Site = {
  films: { title: string; watched: string; rating: number; poster: string | null }[];
  suggestions: { id: string; kind: 'movie' | 'tv' | 'text'; title: string; year: string; poster: string | null; count: number; last: number; notes: { note: string; name: string; at: number }[] }[];
  posts: { slug: string; title: string; date: string; draft: boolean }[];
  wishes: { pending: Wish[]; sewn: Wish[] };
  canPublish: boolean;
};
export type App = {
  store: Store; today: string; yesterday: string; month: string; setMonth: (m: string) => void;
  to: string; go: Go; edit: (e: Entry) => void; add: () => void; receipt: (f: Blob) => void;
  toast: (text: string, undo?: () => void) => void;
  site?: Site; siteError: string; loadSite: () => Promise<void>; setSite: (s: Site) => void;
};
export const Ctx = createContext<App>(null!);
export const useApp = () => useContext(Ctx);

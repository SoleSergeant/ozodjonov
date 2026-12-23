import { getCollection } from 'astro:content';

// Drafts show while running locally, never on the published site.
export async function getPosts() {
  const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

// A post's own description, or its first sentence or two as plain text (for link previews).
export function excerpt(post: { body?: string; data: { description?: string } }, max = 160) {
  if (post.data.description) return post.data.description;
  const text = (post.body ?? '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\\+\s*$/gm, ' ') // line breaks written as a backslash
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > 40 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

// The line a post opens with, for lists: its description, or its first line of text.
export function opening(post: { body?: string; data: { title: string; description?: string } }, max = 120) {
  if (post.data.description) return post.data.description;
  const lines = (post.body ?? '')
    .split('\n')
    .map((l) => excerpt({ body: l.replace(/\\+\s*$/, ''), data: {} }, max))
    .filter(Boolean);
  // Skip a first heading that only says the title again.
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const title = words(post.data.title);
  const repeats = (l: string) => words(l).length <= title.length + 1 && title.filter((w) => words(l).includes(w)).length * 3 >= title.length * 2;
  return lines.find((l) => !repeats(l)) ?? '';
}

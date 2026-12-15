// Only browser-safe credentials may be returned to the client.
export function clientSettings(url?: string, key?: string) {
  if (
    !url ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !key ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)
  )
    return null;
  return { url, key };
}

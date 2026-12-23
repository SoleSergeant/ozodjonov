import { clientSettings } from "./access";

type Settings = ReturnType<typeof clientSettings>;

/** The page may load only its own code, and talk only to itself and its Supabase project. */
export function contentPolicy(settings: Settings, nonce: string) {
  const api = settings ? " " + settings.url : "";
  const uploads = settings
    ? " " + settings.url.replace(".supabase.co", ".storage.supabase.co")
    : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${api}${uploads}`,
    `img-src 'self' data:${api}`,
    `media-src 'self'${api}`,
    `frame-src 'self'${api}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

/** Runs the app and adds the security headers to its answer. */
export async function secured(
  request: Request,
  settings: Settings,
  render: (request: Request) => Response | Promise<Response>,
) {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentPolicy(settings, nonce);
  // The framework reads the nonce from here and puts it on its own scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  headers.delete("Content-Security-Policy-Report-Only");
  const answer = await render(new Request(request, { headers }));

  const response = new Response(answer.body, answer);
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  // Each page carries its own nonce, so a stored copy must never be reused.
  if (response.headers.get("Content-Type")?.startsWith("text/html"))
    response.headers.set("Cache-Control", "no-store");
  return response;
}

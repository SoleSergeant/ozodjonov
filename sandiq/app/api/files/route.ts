import { env } from "cloudflare:workers";
import { clientSettings } from "../../../worker/access";
declare global {
  namespace Cloudflare {
    interface Env {
      SUPABASE_URL?: string;
      SUPABASE_PUBLISHABLE_KEY?: string;
    }
  }
}
export const dynamic = "force-dynamic";
// Files go directly to private Storage under the signed-in user's RLS policies.
export function GET() {
  const config = clientSettings(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);
  return Response.json(config || { error: "Supabase setup is pending." }, {
    status: config ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}

import handler from "vinext/server/fetch-handler";
import { clientSettings } from "./access";
import { secured } from "./headers";

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const render = (r: Request) => handler.fetch(r, env, ctx);
    // The development server needs its own inline scripts and web socket.
    if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV)
      return render(request);
    return secured(
      request,
      clientSettings(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY),
      render,
    );
  },
};

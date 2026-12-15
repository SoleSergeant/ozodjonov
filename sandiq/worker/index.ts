import handler from 'vinext/server/fetch-handler'
import { isOwner, type Settings } from './access'

export default {
  async fetch(request: Request, env: Settings, ctx: ExecutionContext) {
    if (import.meta.env.PROD && !(await isOwner(request, env))) {
      return new Response('Sandiq requires an authorized Cloudflare Access session.', {
        status: 403, headers: { 'Cache-Control': 'no-store' }
      })
    }
    return handler.fetch(request, env, ctx)
  }
}

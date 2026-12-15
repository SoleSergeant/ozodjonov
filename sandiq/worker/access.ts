import { createRemoteJWKSet, jwtVerify } from 'jose'

export interface Settings {
  ACCESS_TEAM?: string
  ACCESS_AUD?: string
  OWNER_EMAIL?: string
}

const keysets = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

export async function isOwner(req: Request, settings: Settings) {
  const team = settings.ACCESS_TEAM?.trim().toLowerCase()
  const audience = settings.ACCESS_AUD?.trim()
  const owner = settings.OWNER_EMAIL?.trim().toLowerCase()
  const token = req.headers.get('Cf-Access-Jwt-Assertion')
  if (!team || !/^[a-z0-9-]+$/.test(team) || !audience || !owner || !token) return false
  const issuer = 'https://' + team + '.cloudflareaccess.com'
  let keys = keysets.get(issuer)
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer))
    keysets.set(issuer, keys)
  }
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'email']
    })
    return typeof payload.email === 'string' && payload.email.toLowerCase() === owner
  } catch {
    return false
  }
}

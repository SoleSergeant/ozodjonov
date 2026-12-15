import { readdirSync } from 'node:fs'
import { Miniflare, Response } from 'miniflare'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const issuer = 'https://test-team.cloudflareaccess.com'
const { publicKey, privateKey } = await generateKeyPair('RS256')
const jwk = { ...await exportJWK(publicKey), kid: 'local-key', alg: 'RS256' }
const sign = (email, audience = 'test-aud', expires = '5m') =>
  new SignJWT({email}).setSubject('test-id').setIssuer(issuer).setAudience(audience)
    .setExpirationTime(expires).setProtectedHeader({alg:'RS256', kid:jwk.kid}).sign(privateKey)
const owner = 'owner@example.org'
const mf = new Miniflare({
  modulesRoot:resolve('dist/server'),modules:['index.js', ...readdirSync('dist/server',{recursive:true}).filter(p=>p.endsWith('.js')&&p!=='index.js')].map(p=>({type:'ESModule',path:resolve('dist/server',p)})),
  compatibilityDate:'2026-05-15', compatibilityFlags:['nodejs_compat'],
  r2Buckets: ['BUCKET'], bindings:{ ACCESS_TEAM:'test-team', ACCESS_AUD:'test-aud', OWNER_EMAIL:owner },
  outboundService: async req => {
    assert.equal(req.url, issuer+'/cdn-cgi/access/certs')
    return Response.json({keys:[jwk]})
  }
})
const request = (jwt, path='', options={}) => mf.dispatchFetch('https://example.org/api/files'+path,
  { ...options, headers:{'Cf-Access-Jwt-Assertion':jwt, ...options.headers} })
try {
  assert.equal((await request('')).status,403)
  assert.equal((await request(await sign('someone@example.org'))).status,403)
  assert.equal((await request(await sign(owner,'other'))).status,403)
  assert.equal((await request(await sign(owner,'test-aud','-2m'))).status,403)
  const jwt=await sign(owner)
  const response=await request(jwt,'?op=add&name=example.txt',{method:'POST',headers:{'x-sandiq':'1','content-length':'9'},body:'test data'})
  assert.equal(response.status,200, response.status===200?'':await response.text())
  const id=(await response.json()).files[0].id
  assert.equal((await request('', '?id='+id)).status,403)
  assert.equal(await (await request(jwt,'?id='+id+'&download=1')).text(),'test data')
  console.log('Access checks and R2 upload/download passed.')
} finally { await mf.dispose() }

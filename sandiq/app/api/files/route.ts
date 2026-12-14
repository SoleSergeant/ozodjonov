import {env} from 'cloudflare:workers'
import initial from '../../defaults.json'
declare global {namespace Cloudflare {interface Env{BUCKET:R2Bucket}}}
export const dynamic='force-dynamic'
const err=(s:string,status=400)=>Response.json({error:s},{status})
function owner(req:Request){return req.headers.get('oai-authenticated-user-id')||(process.env.NODE_ENV==='development'?'preview':'')}
async function read(key:string){
 const obj=await env.BUCKET.get(key)
 const state:any=obj?await obj.json():structuredClone(initial)
 for(const sample of state.files)if(sample.id==="demo8"&&sample.name==="Relay logo.svg"){sample.name="Sandiq logo.svg";sample.size=initial.files[8].size}
 return {state,etag:obj?.etag}
}
export async function GET(req:Request){
 const user=owner(req);if(!user)return err('Sign in required',401)
 const key=user+'/archive.json'
 const u=new URL(req.url),id=u.searchParams.get('id')
 const {state}=await read(key)
 if(!id)return Response.json(state,{headers:{'Cache-Control':'no-store'}})
 const f=state.files.find((x:any)=>x.id===id)
 if(!f||f.demo)return err('File unavailable',404)
 const range=req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
 const start=Number(range?.[1]||0),end=Math.min(Number(range?.[2]||f.size-1),f.size-1)
 if(range&&(start>end||start>=f.size))return err('Invalid range',416)
 const o=await env.BUCKET.get(user+'/data/'+id,range?{range:{offset:start,length:end-start+1}}:{})
 if(!o)return err('Missing file',404)
 const type=/^(image\/(jpeg|png|webp|gif|avif|bmp)|video\/(mp4|webm|ogg|quicktime)|audio\/[\w.+-]+|application\/pdf|text\/plain)$/.test(f.type)?f.type:'application/octet-stream'
 const headers=new Headers({'Content-Type':type,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Disposition':(u.searchParams.has('download')||type==='application/octet-stream'?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(f.name).replace(/'/g,'%27')})
 if(range)headers.set('Content-Range','bytes '+start+'-'+end+'/'+f.size)
 return new Response(o.body as any,{headers,status:range?206:200})
}
export async function POST(req:Request){
 if(req.headers.get('x-sandiq')!=='1'||req.headers.get('sec-fetch-site')==='cross-site')return err('Denied',403)
 const user=owner(req);if(!user)return err('Sign in required',401)
 const key=user+'/archive.json'
 const p=new URL(req.url).searchParams,op=p.get('op'),id=p.get('id'),name=p.get('name')?.trim(),folder=p.get('folder')||''
 const {state:s,etag}=await read(key)
 const f=s.files.find((x:any)=>x.id===id)
 if(['add','folder','rename','renameFolder'].includes(op||'')&&(!name||name.length>240))return err('Use a name of 1–240 characters')
 if(folder&&!s.folders.includes(folder))return err('Folder no longer exists. Refresh the page.')
 let uploaded=''
 if(op==='add'){
 const size=Number(req.headers.get('content-length'))
 if(!req.body||!size||size>90*1024*1024)return err('Choose a nonempty file up to 90 MB')
 uploaded=crypto.randomUUID()
 const data=await env.BUCKET.put(user+'/data/'+uploaded,req.body as any)
 if(!data)return err("Upload failed",500)
 s.files.unshift({id:uploaded,name,folder,size:data.size,type:req.headers.get('content-type')||'',created:Date.now()})
 }else if(op==='folder'||op==='renameFolder'){
 if(s.folders.some((x:string)=>x.toLowerCase()===name!.toLowerCase()&&x!==folder)||['All files','Recent','Starred','Trash'].includes(name!))return err('Choose a different folder name')
 if(op==='folder')s.folders.push(name)
 else if(folder){s.folders[s.folders.indexOf(folder)]=name;s.files.forEach((x:any)=>{if(x.folder===folder)x.folder=name})}
 }else if(op==='removeFolder'&&folder){
 if(s.files.some((x:any)=>x.folder===folder))return err('Move all files out first, including trashed files.')
 s.folders=s.folders.filter((x:string)=>x!==folder)
 }else if(op==='clearDemo')s.files=s.files.filter((x:any)=>!x.demo)
 else if(!f)return err('File no longer exists')
 else if(op==='star')f.star=!f.star
 else if(op==='trash')f.trash=!f.trash
 else if(op==='delete'&&f.trash)s.files=s.files.filter((x:any)=>x.id!==id)
 else if(op==='move')f.folder=folder
 else if(op==='rename')f.name=name
 else return err('Unknown operation')
 const saved=await env.BUCKET.put(key,JSON.stringify(s),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'}})
 if(!saved){if(uploaded)await env.BUCKET.delete(user+'/data/'+uploaded);return err('Archive changed elsewhere. Refresh and retry.',409)}
 if(op==='delete'&&!f.demo)await env.BUCKET.delete(user+'/data/'+id)
 return Response.json(s)
}

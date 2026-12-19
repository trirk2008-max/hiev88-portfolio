'use strict'
const $=id=>document.getElementById(id), msg=s=>$('status').textContent=s
let items,base,dirty=false,pending=new Map()
if(location.origin==='http://127.0.0.1:47631'){
$('editor').hidden=false
$('open').hidden=true
$('note').textContent='Changes become public after publishing. Enter your PIN to publish.'
function row(a,file){
 const article=document.createElement('article')
 article.innerHTML='<div><img alt=""></div><div><label>Title<input required maxlength="100"></label><label>Category<select><option>Worlds</option><option>Nature</option><option>Architecture</option><option>Stylized</option></select></label><label>Description<textarea maxlength="600"></textarea></label></div>'
 const img=article.querySelector('img')
 img.src=file?URL.createObjectURL(file):'../images/'+a.id+'s.webp'
 article.querySelectorAll('input,select,textarea').forEach((el,i)=>{
 const k=['title','category','en'][i];el.value=a[k];el.oninput=()=>{dirty=true;a[k]=el.value}
 })
 if(file){
 const b=document.createElement('button');b.textContent='Discard';b.onclick=()=>{URL.revokeObjectURL(img.src);article.remove();pending.delete(a.id);items=items.filter(v=>v!==a);msg(pending.size+' new images')};article.firstChild.append(b)
 $('rows').prepend(article)
 }else $('rows').append(article)
}
fetch('../gallery.json',{cache:'no-store'}).then(r=>r.json()).then(data=>{
 items=data;base=JSON.stringify(data);items.forEach(a=>row(a));msg(items.length+' images');$('save').disabled=false
}).catch(()=>msg('Reload to retry.'))
$('files').onchange=e=>{
 const files=[...e.target.files];e.target.value=''
 addImages(files)
}
document.addEventListener('paste',e=>{
 const files=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'))
 if(!files.length)return
 e.preventDefault()
 addImages(files)
})
function addImages(files){
 if(!files.length||$('files').disabled)return
 if(!items)return msg('Wait for the gallery to load, then try again.')
 if(files.length+pending.size>10)return msg('Up to 10 new images at once. '+pending.size+' already added.')
 if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)))return msg('Use JPG, PNG or WebP images.')
 for(const f of files){
 const a={id:crypto.randomUUID(),title:f.name.replace(/\.[^.]+$/,''),category:'Worlds',en:''}
 pending.set(a.id,f);items.unshift(a);row(a,f);dirty=true
 }
 msg(pending.size===1?'1 new image':pending.size+' new images')
 const first=$('rows').firstElementChild
 first.scrollIntoView({block:'start'})
 const title=first.querySelector('input')
 title.focus({preventScroll:true})
 title.select()
}
async function encode(file){
 const bitmap=await createImageBitmap(file)
 const results=[]
 for(const size of [2100,800]){
 const c=document.createElement('canvas'),scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height))
 c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
 c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height)
 const url=c.toDataURL('image/webp',.87)
 if(!url.startsWith('data:image/webp'))throw Error('Use Chrome to encode WebP.')
 results.push(url.split(',')[1])
 }
 bitmap.close();return results
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
$('save').onclick=async()=>{
 if(!dirty)return msg('No changes yet.')
 if(items.some(a=>!a.title.trim()||!a.en.trim()))return msg('Enter a title and description for each image.')
 const pin=$('key').value
 if(pin.length!==4)return msg('Enter the four-digit PIN.')
 $('key').value=''
 const lock=v=>document.querySelectorAll('input,button,textarea,select').forEach(el=>el.disabled=v)
 lock(true)
 try{
 msg('Publishing…')
 const uploads={}
 for(const [id,file] of pending)uploads[id]=await encode(file)
 const r=await fetch('/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin,base:JSON.parse(base),items,uploads})})
 if(!r.ok)throw Error(await r.text())
 dirty=false;msg('Published. Allow a few minutes for the site to update. Reload to edit again.')
 }catch(e){msg(e.message);lock(false)}
}
}


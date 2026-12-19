'use strict'
const $=id=>document.getElementById(id), msg=s=>$('status').textContent=s
let items,base,dirty=false,pending=new Map()
function row(a,file){
 const article=document.createElement('article')
 article.innerHTML='<div><img alt=""></div><div><label>Tên tác phẩm<input required maxlength="100"></label><label>Danh mục<select><option>Worlds</option><option>Nature</option><option>Architecture</option><option>Stylized</option></select></label><label>Mô tả tiếng Việt<textarea maxlength="600"></textarea></label><label>Mô tả tiếng Anh<textarea maxlength="600"></textarea></label></div>'
 const img=article.querySelector('img')
 img.src=file?URL.createObjectURL(file):'../images/'+a.id+'s.webp'
 article.querySelectorAll('input,select,textarea').forEach((el,i)=>{
 const k=['title','category','vi','en'][i];el.value=a[k];el.oninput=()=>{dirty=true;a[k]=el.value}
 })
 if(file){
 const b=document.createElement('button');b.textContent='Bỏ ảnh mới';b.onclick=()=>{URL.revokeObjectURL(img.src);article.remove();pending.delete(a.id);items=items.filter(v=>v!==a);msg(pending.size+' ảnh mới')};article.firstChild.append(b)
 $('rows').prepend(article)
 }else $('rows').append(article)
}
fetch('../gallery.json',{cache:'no-store'}).then(r=>r.json()).then(data=>{
 items=data;base=JSON.stringify(data);items.forEach(a=>row(a));msg(items.length+' ảnh');$('save').disabled=false
}).catch(()=>msg('Không tải được thư viện. Hãy tải lại trang.'))
$('files').onchange=e=>{
 const files=[...e.target.files];e.target.value=''
 if(!items||files.length+pending.size>10||files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)))return msg('Kiểm tra định dạng và số lượng ảnh.')
 for(const f of files){
 const a={id:crypto.randomUUID(),title:f.name.replace(/\.[^.]+$/,''),category:'Worlds',vi:'',en:''}
 pending.set(a.id,f);items.unshift(a);row(a,f);dirty=true
 }
 msg(pending.size+' ảnh mới')
}
async function encode(file){
 const bitmap=await createImageBitmap(file)
 const results=[]
 for(const size of [2100,800]){
 const c=document.createElement('canvas'),scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height))
 c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
 c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height)
 const url=c.toDataURL('image/webp',.87)
 if(!url.startsWith('data:image/webp'))throw Error('Hãy dùng Chrome để chuyển ảnh sang WebP.')
 results.push(url.split(',')[1])
 }
 bitmap.close();return results
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
$('save').onclick=async()=>{
 const key=$('key').value.trim()
 if(!dirty)return msg('Chưa có thay đổi.')
 if(items.some(a=>!a.title.trim()||!(a.vi.trim()||a.en.trim())))return msg('Điền tên và ít nhất một mô tả cho mỗi ảnh.')
 if(!key)return msg('Nhập mã GitHub để đăng.')
 $('key').value=''
 const lock=v=>document.querySelectorAll('input,button,textarea,select').forEach(el=>el.disabled=v)
 lock(true)
 async function api(path,body,method){
 const r=await fetch('https://api.github.com/repos/trirk2008-max/hiev88-portfolio/'+path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',redirect:'error'})
 if(!r.ok)throw Error('GitHub '+r.status+' — Kiểm tra mã, quyền Contents hoặc phiên bản mới trên GitHub.')
 return r.json()
 }
 try{
 msg('Đang kiểm tra phiên bản…')
 const head=await api('commits/main')
 const old=await api('contents/gallery.json?ref='+head.sha)
 if(JSON.stringify(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(old.content),c=>c.charCodeAt(0)))))!==base)throw Error('Thư viện đã thay đổi. Đợi GitHub Pages cập nhật rồi tải lại trang.')
 const clean=items.map(a=>({...a,vi:a.vi.trim()||a.en,en:a.en.trim()||a.vi}))
 const tree=[{path:'gallery.json',mode:'100644',type:'blob',content:JSON.stringify(clean,null,1)}]
 let n=0
 for(const [id,file] of pending){
 msg('Đang tải ảnh '+(++n)+' / '+pending.size)
 const pair=await encode(file)
 for(const [i,content] of pair.entries()){
 const blob=await api('git/blobs',{content,encoding:'base64'})
 tree.push({path:'images/'+id+(i?'s':'')+'.webp',mode:'100644',type:'blob',sha:blob.sha})
 }}
 const root=await api('git/trees',{base_tree:head.commit.tree.sha,tree})
 const commit=await api('git/commits',{message:'Update portfolio gallery',tree:root.sha,parents:[head.sha]})
 await api('git/refs/heads/main',{sha:commit.sha,force:false},'PATCH')
 dirty=false;msg('Đã đăng. Đợi vài phút rồi tải lại trang để tiếp tục.')
 }catch(e){msg(e.message);lock(false)}
}

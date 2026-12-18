import {useEffect,useState,useRef,createContext,useContext} from 'react'
import type {Product,OrderRecord,StoreSettings,CartItem} from './types'
import {formatUZS} from './utils/format'
import type {Lang} from './i18n/translations'
type Entry={video?:string,photos?:string,guide?:string,review?:string,story?:string}
type Feed={entries:Record<string,Entry>,top:string[]}
export const Studio=createContext<Feed>({entries:{},top:[]})
export function useFeed(){
 const [data,set]=useState<Feed>({entries:{},top:[]})
 useEffect(()=>{function refresh(){fetch('/api/atelier',{cache:'no-store'}).then(r=>r.json()).then(d=>{if(d.entries&&Array.isArray(d.top))set(d)}).catch(()=>{})}
 refresh();window.addEventListener('edition',refresh);return()=>window.removeEventListener('edition',refresh)},[])
 return data
}
export function track(event:string,data:Record<string,unknown>={}){
 const w=window as any
 const q=new URLSearchParams(location.search)
 const campaign=Object.fromEntries(['utm_source','utm_medium','utm_campaign','utm_content'].filter(k=>q.has(k)).map(k=>[k,q.get(k)?.slice(0,80)]))
 ;(w.dataLayer ||= []).push({event,ecommerce:null,...campaign,...data})
 const meta=({view_item:'ViewContent',add_to_cart:'AddToCart',begin_checkout:'InitiateCheckout',generate_lead:'Lead'} as Record<string,string>)[event]
 if(meta&&typeof w.fbq==='function')w.fbq('track',meta,{currency:'UZS',value:data.value})
}
const name=(p:Product,l:Lang)=>l==='ru'?p.nameRu:p.nameUz
const looks=[
 ['Old Money','brown-knit-bomber','brown-wool-trousers','brown-suede-loafers'],
 ['Business','navy-car-coat','brown-wool-trousers','black-oxford-shoes'],
 ['Casual','grey-knit-cardigan','indigo-jeans','espresso-suede-sneakers'],
 ['Streetwear','terracotta-puffer','indigo-jeans','black-white-sneakers'],
 ['Minimal','charcoal-knit-cardigan','indigo-jeans','black-suede-loafers'],
 ['Evening','taupe-knit-blazer','brown-wool-trousers','black-derby-shoes'],
 ['Campus','plum-quilted-vest','indigo-jeans','grey-suede-runner']
]
type Props={products:Product[],lang:Lang,open:(p:Product)=>void}
export function Edition({products,lang,open,shop,add,settings}:Props & {shop:()=>void,add:(p:Product,size:string)=>void,settings:StoreSettings}){
 const {entries,top}=useContext(Studio)
 const ru=lang==='ru', money=(n:number)=>formatUZS(n,lang)
 const [current,pick]=useState(''),[sizes,select]=useState<Record<string,string>>({})
 const [story,show]=useState(''),dialog=useRef<HTMLDialogElement>(null)
 const available=products.filter(p=>p.inStock!==false&&p.colors.length&&p.sizes.length)
 const find=(id:string)=>available.find(p=>p.id===id)
 const sets=looks.map(([title,...ids])=>({title,items:ids.map(id=>find('francolli-'+id)).filter((p):p is Product=>!!p)})).filter(s=>s.items.length===3)
 const chosen=sets.find(s=>s.title===current)||sets[0]
 const hero=chosen?.items[0]||available[0]
 const best=top.map(find).filter((p):p is Product=>!!p).slice(0,4)
 const shelf=best.length?best:available.filter(p=>p.isNewCollection).slice(0,4)
 const stories=available.filter(p=>entries[p.id]?.story||entries[p.id]?.video)
 const featured=stories.length?stories:available.filter(p=>p.isNewCollection&&p.image).slice(0,6)
 const item=find(story)
 const reviews=available.filter(p=>entries[p.id]?.review).slice(0,3)
 if(!hero)return null
 const total=chosen?.items.reduce((s,p)=>s+p.price,0)||0
 return <div className="edition">
 <div className="atelierCover">
 <div><span>FRANCOLLI &nbsp; / &nbsp; MENSWEAR</span>
 <h1>{ru?'Стиль говорит за вас.':'Uslubingiz sizdan oldin gapirsin.'}</h1>
 <p>{ru?'Выберите вещь или соберите весь образ.':'Bitta kiyim tanlang yoki butun obrazni jamlang.'}</p>
 <button className="ink" onClick={shop}>{ru?'Вся коллекция':'Kolleksiyani ko‘rish'} ↗</button>
 {chosen&&<button className="textLink" onClick={()=>document.getElementById('looks')?.scrollIntoView()}>{ru?'Готовые образы':'Tayyor obrazlar'} ↓</button>}</div>
 <button className="plate" onClick={()=>open(hero)}>{hero.image&&<img fetchPriority="high" src={hero.image} alt={name(hero,lang)}/>}<span>{name(hero,lang)} · {money(hero.price)} ↗</span></button>
 </div>
 {settings.freeDeliveryThreshold>0&&<p className="promise">{ru?'Бесплатная доставка от ':'Bepul yetkazib berish · '}{money(settings.freeDeliveryThreshold)}{ru?'':' dan boshlab'}</p>}
 <div className="stories">{featured.map(p=><button key={p.id} onClick={()=>{show(p.id);dialog.current?.showModal()}}><img src={p.image} alt=""/>{entries[p.id]?.story||name(p,lang)}</button>)}</div>
 <dialog ref={dialog} onClose={()=>show('')} className="story">{item&&<>
 <button className="dismiss" aria-label={ru?'Закрыть':'Yopish'} onClick={()=>dialog.current?.close()}>×</button>
 {entries[item.id]?.video?<video src={entries[item.id].video} controls playsInline autoPlay muted/>:<img src={item.image} alt={name(item,lang)}/>}
 <button className="ink" onClick={()=>{dialog.current?.close();open(item)}}>{name(item,lang)} · {money(item.price)} ↗</button>
 <button className="next" onClick={()=>show(featured[(featured.indexOf(item)+1)%featured.length].id)}>{ru?'Далее':'Keyingisi'} →</button></>}</dialog>
 {chosen&&<section id="looks"><h2>{ru?'Готовые образы':'Tayyor obrazlar'}</h2>
 <div className="lookTabs">{sets.map(s=><button key={s.title} aria-pressed={chosen===s} onClick={()=>pick(s.title)}>{s.title}</button>)}</div>
 <div className="pieces">{chosen.items.map(p=><div key={p.id}><button onClick={()=>open(p)}><img loading="lazy" src={p.image} alt=""/>{name(p,lang)}<b>{money(p.price)}</b></button>
 <select value={sizes[p.id]||''} aria-label={name(p,lang)} onChange={e=>select({...sizes,[p.id]:e.target.value})}><option value="">{ru?'Выберите размер':'O‘lchamni tanlang'}</option>{p.sizes.map(s=><option key={s}>{s}</option>)}</select></div>)}</div>
 <div className="lookBuy"><span>{ru?'Всего':'Jami'} · {money(total)}</span>
 <button className="ink" disabled={!chosen.items.every(p=>p.sizes.includes(sizes[p.id]))} onClick={()=>{chosen.items.forEach(p=>add(p,sizes[p.id]));track('add_look',{look:chosen.title});select({})}}>{ru?'Весь образ в корзину':'Obrazni savatga qo‘shish'} +</button></div></section>}
 {!!shelf.length&&<section><h2>{best.length?(ru?'Хиты продаж':'Eng ko‘p sotilganlar'):(ru?'Новинки':'Yangi kelganlar')}</h2><div className="shelf">{shelf.map(p=><button key={p.id} onClick={()=>open(p)}><img src={p.image} loading="lazy" alt=""/>{name(p,lang)}<b>{money(p.price)}</b></button>)}</div></section>}
 {!!reviews.length&&<section><h2>{ru?'Отзывы':'Mijozlar fikri'}</h2>{reviews.map(p=><blockquote key={p.id}>“{entries[p.id].review}” <button className="textLink" onClick={()=>open(p)}>{name(p,lang)} ↗</button></blockquote>)}</section>}
 </div>
}
export function DetailTools({p,lang}:{p:Product,lang:Lang}){
 const e=useContext(Studio).entries[p.id]||{},ru=lang==='ru'
 const [copied,set]=useState(false)
 const url=new URL(location.pathname,location.origin);url.searchParams.set('product',p.id)
 return <div className="detailTools">{p.image&&<Fitting src={p.image} ru={ru}/>}
 <details><summary>{ru?'Как подобрать размер':'O‘lchamni qanday tanlash kerak?'}</summary>
 <p>{p.category==='footwear'?(ru?'Измерьте стопу от пятки до кончика самого длинного пальца.':'Tovondan eng uzun barmoq uchigacha o‘lchang.'):(ru?'Сравните с вещью такого же кроя. Измерьте ширину и длину на ровной поверхности.':'Sizga mos kiyimni tekis joyga yoyib, eni va uzunligini o‘lchang.')}</p>
 <p style={{whiteSpace:'pre-line'}}>{e.guide||(ru?'Уточните замеры у консультанта до заказа.':'Buyurtmadan oldin aniq o‘lchovlarni maslahatchidan so‘rang.')}</p></details>
 {e.photos?.split(/\s+/).filter(Boolean).map(src=><img key={src} loading="lazy" src={src} alt={name(p,lang)}/>)}
 {e.video&&<video playsInline controls preload="none" src={e.video}/>}
 {e.review&&<blockquote>“{e.review}”</blockquote>}
 <button className="textLink" onClick={async()=>{try{await navigator.clipboard.writeText(url.href);set(true)}catch{window.prompt('URL',url.href)}}}>{copied?(ru?'Скопировано':'Nusxalandi'):(ru?'Скопировать ссылку':'Havolani nusxalash')} ↗</button></div>
}
export function Editor({orders,token,products}:{orders:OrderRecord[],token:string|null,products:Product[]}){
 const {entries}=useContext(Studio)
 const [id,select]=useState(''),[entry,edit]=useState<Entry>({}),[msg,say]=useState('')
 const done=orders.filter(o=>o.status==='delivered'),sales=done.reduce((n,o)=>n+o.totalAmount,0)
 const buyers=new Map<string,number>()
 done.forEach(o=>{const phone=o.customerPhone.replace(/\D/g,'').slice(-9);buyers.set(phone,(buyers.get(phone)||0)+o.totalAmount)})
 return <details className="editor"><summary>Marketing · {done.length} ta yetkazilgan buyurtma · O‘rtacha chek {formatUZS(Math.round(sales/(done.length||1)),'uz')}</summary>
 <Club orders={orders}/><p>Yetkazilgan buyurtmalar jami {formatUZS(sales,'uz')} · {buyers.size} xaridor · {done.length-buyers.size} takroriy xarid</p>
 <select value={id} onChange={ev=>{select(ev.target.value);edit(entries[ev.target.value]||{});say('')}}><option value="">Mahsulotni tanlang</option>{products.map(p=><option key={p.id} value={p.id}>{p.nameUz}</option>)}</select>
 {id&&<form onSubmit={async ev=>{ev.preventDefault();say('…');try{const res=await fetch('/api/admin/atelier',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id,entry})});if(!res.ok)throw Error();window.dispatchEvent(new Event('edition'));say('Saqlandi')}catch{say('Saqlanmadi. Havolalar va kirish huquqini tekshiring.')}}}>
 {Object.entries({story:'Story sarlavhasi',video:'Video · HTTPS MP4',photos:'Rasmlar · har qatorga bitta HTTPS manzil, 7 tagacha',guide:'O‘lchamlar (sm), model bo‘yi va o‘lchami',review:'Haqiqiy mijoz fikri · faqat ruxsat bilan, shaxsiy ma’lumotsiz'}).map(([k,v])=><label key={k}>{v}<textarea maxLength={k==='photos'?7000:1000} value={entry[k as keyof Entry]||''} onChange={ev=>edit({...entry,[k]:ev.target.value})}/></label>)}
 <button className="ink">Saqlash</button> <output>{msg}</output></form>}</details>
}
export function Extra({items,products,lang,open,remaining}:Props & {items:CartItem[],remaining:number}){
 const p=products.filter(p=>p.inStock!==false&&p.category==='accessories'&&!items.some(i=>i.productId===p.id)).sort((a,b)=>Math.abs(a.price-remaining)-Math.abs(b.price-remaining))[0]
 return p?<button type="button" className="extra" onClick={()=>open(p)}><img src={p.image} alt=""/><span>{lang==='ru'?'Дополнить образ':'Obrazni to‘ldiring'} ↗<br/>{name(p,lang)} · {formatUZS(p.price,lang)}</span></button>:null
}

function Fitting({src,ru}:{src:string,ru:boolean}){
 const [photo,put]=useState(''),[width,size]=useState(55),[x,move]=useState(50),[y,top]=useState(38),[opacity,fade]=useState(80)
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo)},[photo])
 return <details onToggle={ev=>{if(!ev.currentTarget.open)put('')}}>
 <summary>{ru?'Примерка по фото':'Suratda sinab ko‘rish'}</summary>
 <p>{ru?'Ручное наложение, не определяет размер. Фото остаётся на устройстве.':'Rasmni qo‘lda moslang. Bu o‘lchamni aniqlamaydi. Suratingiz qurilmada qoladi.'}</p>
 <input type="file" className="w-full my-3" accept="image/png,image/jpeg,image/webp" onChange={ev=>{const file=ev.target.files?.[0];if(file)put(URL.createObjectURL(file));ev.target.value=''}}/>
 {photo&&<><div style={{position:'relative',overflow:'hidden'}}><img src={photo} alt="" style={{margin:0}}/><img src={src} alt="" style={{position:'absolute',left:x+'%',top:y+'%',width:width+'%',transform:'translate(-50%,-50%)',mixBlendMode:'multiply',opacity:opacity/100,margin:0}}/></div>
 {[width,x,y,opacity].map((n,i)=><label key={i} style={{display:'block'}}>{(ru?['Ширина','По горизонтали','По вертикали','Видимость']:['Kengligi','Chap / o‘ng','Yuqori / past','Ko‘rinishi'])[i]}<input style={{width:'100%'}} type="range" value={n} onChange={ev=>[size,move,top,fade][i](+ev.target.value)}/></label>)}
 <button className="textLink" onClick={()=>put('')}>{ru?'Удалить фото':'Suratni o‘chirish'}</button></>}</details>
}
function Club({orders}:{orders:OrderRecord[]}){
 const [phone,set]=useState('')
 const key=phone.replace(/\D/g,'').slice(-9)
 const history=orders.filter(o=>o.status==='delivered'&&o.customerPhone.replace(/\D/g,'').slice(-9)===key).reverse()
 let paid=0,points=0
 for(const o of history){points+=Math.floor(o.subtotal*(paid>=15000000?10:paid>=7000000?7:paid>=3000000?5:3)/100);paid+=o.subtotal}
 const tier=paid>=15000000?'Diamond 10%':paid>=7000000?'Platinum 7%':paid>=3000000?'Gold 5%':'Silver 3%'
 return <details><summary>FRANCOLLI CLUB · hisoblash sinovi</summary><p>Oxirgi 500 buyurtmadagi yetkazilgan xaridlar bo‘yicha taxmin. Ball berilmaydi va hisobdan yechilmaydi.</p>
 <label>Telefon <input type="tel" value={phone} onChange={ev=>set(ev.target.value)} className="border p-2"/></label>
 {key.length===9&&<p>{tier} · {points} ball · {history.length} ta xarid</p>}</details>
}
export function Analytics({lang}:{lang:Lang}){
 const id=import.meta.env.VITE_GTM_ID||''
 const [answer,choose]=useState('')
 const enabled=/^GTM-[A-Z0-9]+$/.test(id)
 useEffect(()=>{if(!enabled||answer!=='yes'||document.getElementById('fr-gtm'))return
 const script=document.createElement('script');script.id='fr-gtm';script.async=true;script.src='https://www.googletagmanager.com/gtm.js?id='+id
 ;((window as any).dataLayer ||= []).push({'gtm.start':Date.now(),event:'gtm.js'})
 document.head.appendChild(script)},[answer,id,enabled])
 const ru=lang==='ru'
 return !enabled||answer?null:<aside className="p-4 bg-stone-100 text-center text-sm">{ru?'Разрешить аналитику и рекламные метки?':'Tahlil va reklama vositalariga rozimisiz?'} <button className="textLink" onClick={()=>choose('no')}>{ru?'Нет':'Yo‘q'}</button><button className="textLink" onClick={()=>choose('yes')}>{ru?'Да':'Ha'}</button></aside>
}

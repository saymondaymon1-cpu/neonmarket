import {createHmac} from 'node:crypto'
import {writeFile,rename} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

const categories=[
 ['Аксессуары','наручные часы',100],
 ['Автотовары','автомобильный держатель телефона',105],
 ['Для дома','настольная лампа',70],
 ['Одежда','футболка',60],
 ['Инструменты','шуруповерт',45],
 ['Электроника','беспроводные наушники',25],
 ['Смартфоны','смартфон android',15]
]
export function normalize(item,group,rate){
 const id=String(item.product_id)
 const name=String(item.product_title||'').trim().slice(0,160)
 const amount=String(item.target_sale_price)
 if(!/^\d{5,20}$/.test(id)||!name||item.target_sale_price_currency!=='RUB'||!/^\d{1,8}(\.\d{1,2})?$/.test(amount))return
 const price=Math.round(Math.round(Number(amount)*100)*(100+rate)/10000)
 if(price<1)return
 let image
 try{image=new URL(item.product_main_image_url)}catch{return}
 if(image.protocol!=='https:'||!image.hostname.endsWith('.alicdn.com')||image.username||image.password||image.port)return
 return {id,group,name,price,image:image.href}
}
export async function collect(env,request=fetch){
 const {ALI_APP_KEY,ALI_APP_SECRET,ALI_TRACKING_ID}=env
 if(!ALI_APP_KEY||!ALI_APP_SECRET||!ALI_TRACKING_ID)throw Error('Missing AliExpress configuration')
 const products=new Map()
 for(const [group,keywords,rate] of categories){
  const params={app_key:ALI_APP_KEY,method:'aliexpress.affiliate.product.query',sign_method:'sha256',timestamp:String(Date.now()),format:'json',v:'2.0',target_language:'RU',target_currency:'RUB',ship_to_country:'RU',tracking_id:ALI_TRACKING_ID,page_size:'20',page_no:'1',keywords}
  const message=Object.keys(params).sort().map(k=>k+params[k]).join('')
  params.sign=createHmac('sha256',ALI_APP_SECRET).update(message).digest('hex').toUpperCase()
  const response=await request('https://api-sg.aliexpress.com/sync?'+new URLSearchParams(params),{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error('API unavailable')
  const data=await response.json()
  const rows=data.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product
  if(!Array.isArray(rows))throw Error('Unexpected AliExpress response')
  const before=products.size
  for(const row of rows){
   const item=normalize(row,group,rate)
   if(item&&!products.has(item.id))products.set(item.id,item)
  }
  if(products.size===before)throw Error('Incomplete catalog')
  if(request===fetch)await new Promise(resolve=>setTimeout(resolve,500))
 }
 return {updatedAt:new Date().toISOString(),products:[...products.values()]}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const catalog=await collect(process.env)
  await writeFile('catalog.tmp',JSON.stringify(catalog))
  await rename('catalog.tmp','public/catalog.json')
  console.log('Updated',catalog.products.length)
 }catch{
  console.error('Catalog unchanged. Check API permissions, RUB prices and category results.')
  process.exitCode=1
 }
}

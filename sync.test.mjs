import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,collect} from './sync.mjs'
const item={product_id:'123456',product_title:'Тест',target_sale_price:'100.00',target_sale_price_currency:'RUB',product_main_image_url:'https://ae01.alicdn.com/test.jpg'}
const env={ALI_APP_KEY:'key',ALI_APP_SECRET:'secret',ALI_TRACKING_ID:'id'}
test('all markups and duplicates',async()=>{
 let id=123450
 const result=await collect(env,async url=>{
  assert.ok(new URL(url).searchParams.get('sign'))
  assert.ok(!url.includes('secret'))
  const row={...item,product_id:String(++id)}
  return Response.json({aliexpress_affiliate_product_query_response:{resp_result:{result:{products:{product:[row,row]}}}}})
 })
 assert.deepEqual(result.products.map(p=>p.price),[200,205,170,160,145,125,115])
})
test('invalid offers',()=>{
 for(const diff of [{target_sale_price_currency:'USD'},{target_sale_price:'0'},{product_main_image_url:'https://alicdn.com.invalid/x'},{product_id:'bad'}])assert.equal(normalize({...item,...diff},'Для дома',70),undefined)
})
test('refuse incomplete refresh',async()=>{
 await assert.rejects(collect(env,async()=>Response.json({})))
 await assert.rejects(collect({}))
})

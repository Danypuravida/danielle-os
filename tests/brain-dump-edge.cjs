const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
let authOK=true,providerOK=true,sent=0,providerCode='',providerStatus=503,empty=false,incomplete=false;
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'public',GEMINI_API_KEY:'test-only'};
const logs=[],requests=[];
const code=stripTypeScriptTypes(fs.readFileSync('supabase/functions/brain-dump-recognize/index.ts','utf8')).replace(/^import .*;$/m,'').replace('export async','async');
const ctx={Request,Response,AbortSignal,JSON,console:{warn:m=>logs.push(m)},createClient:()=>({auth:{getUser:async()=>({data:{user:authOK?{id:'owner'}:null},error:null})}}),fetch:async(url,options)=>{
 sent++;const body=JSON.parse(options.body);requests.push({url,body});
 if(!providerOK)return new Response(JSON.stringify({error:{code:providerCode,type:'upstream_error',message:'private provider detail'}}),{status:providerStatus});
 const text=JSON.stringify({text:empty?'':'Pagar conta\n[?]'});
 if(url.includes('api.openai.com')){
  // Reproduce the live rejection of an image-only input in legacy JSON mode.
  const content=body.input[0].content;
  assert(content.some(x=>x.type==='input_text'&&/json/i.test(x.text)),'OpenAI image request needs an explicit text instruction');
  assert(content.some(x=>x.type==='input_image'&&x.image_url.startsWith('data:image/png;base64,')));
  assert.equal(body.store,false);assert.equal(body.text.format.type,'json_schema');assert.equal(body.text.format.strict,true);
  assert.equal(body.text.format.schema.additionalProperties,false);assert.deepEqual(body.text.format.schema.required,['text']);
  return new Response(JSON.stringify({status:incomplete?'incomplete':'completed',output:[{content:[{type:'output_text',text}]}]}));
 }
 return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'internal thought',thought:true},{text}]}}]}));
},Deno:{env:{get:n=>env[n]},serve:fn=>{ctx.handler=fn}}};
vm.runInNewContext(code,ctx);
const image='data:image/png;base64,aGVsbG8=';
const req=(body,token=true)=>new Request('https://test.local/recognize',{method:'POST',headers:token?{Authorization:'Bearer mock'}:{},body:JSON.stringify(body)});
(async()=>{
 assert.equal((await ctx.handler(req({},false))).status,401);authOK=false;assert.equal((await ctx.handler(req({image}))).status,401);assert.equal(sent,0);
 authOK=true;assert.equal((await ctx.handler(req({image:'https://untrusted/image'}))).status,400);
 let r=await ctx.handler(req({image}));assert.equal(r.status,200);assert.equal((await r.json()).text,'Pagar conta\n[?]');
 providerOK=false;assert.equal((await ctx.handler(req({image}))).status,502);
 // Production uses OpenAI only; the former Gemini-only mock missed this path.
 delete env.GEMINI_API_KEY;env.OPENAI_API_KEY='private-test-key';providerOK=true;
 r=await ctx.handler(req({image}));assert.equal(r.status,200);assert.equal((await r.json()).text,'Pagar conta\n[?]');
 empty=true;r=await ctx.handler(req({image}));assert.equal((await r.json()).text,'');empty=false;
 incomplete=true;assert.equal((await ctx.handler(req({image}))).status,502);incomplete=false;
 providerOK=false;providerStatus=429;providerCode='credit_balance_exhausted';const before=sent;
 r=await ctx.handler(req({image}));assert.equal(r.status,503);let data=await r.json();assert.equal(data.code,'OCR_CREDIT_EXHAUSTED');assert.match(data.error,/sem créditos/);assert.equal(sent,before+1,'billing failure is not retried');
 providerCode='rate_limit_exceeded';r=await ctx.handler(req({image}));assert.equal(r.status,429);assert.equal((await r.json()).code,'OCR_RATE_LIMITED');
 providerStatus=400;providerCode='invalid_request_error';r=await ctx.handler(req({image}));assert.equal(r.status,502);assert(!JSON.stringify(await r.json()).includes('private provider detail'));
 assert(!logs.join('').includes('private-test-key'));assert(!logs.join('').includes(image));assert(!logs.join('').includes('Pagar conta'));
 delete env.OPENAI_API_KEY;assert.equal((await ctx.handler(req({image}))).status,503);
 console.log('PASS: authentication, Gemini thought filtering, OpenAI-only image+text/schema contract, empty/incomplete responses, exhausted credits, rate limits and redacted diagnostics.');
})().catch(e=>{console.error(e);process.exit(1)});

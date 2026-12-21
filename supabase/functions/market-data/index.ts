import { benchmarkRange, housingGrowth, housingRegions, investmentBenchmarks } from "./investment-benchmarks.mjs";
import { evdsDeposits, evdsRows, validRange } from "./deposit-rates.mjs";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const enc = encodeURIComponent;
const json = (body: unknown, status = 200, extra: Record<string,string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", ...extra } });

function jwtSub(auth: string | null) {
  try {
    if (!auth?.startsWith("Bearer ")) return null;
    const token = auth.slice(7), part = token.split(".")[1];
    if (!part) return null;
    const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4);
    return JSON.parse(atob(padded)).sub || null;
  } catch { return null; }
}



async function evdsInflation(startDate:string,endDate:string){
  const key=Deno.env.get("EVDS_API_KEY");
  if(!key) throw new Error("EVDS_API_KEY secret tanımlı değil");
  const series="TP.TUKFIY2025.GENEL";
  // TCMB'nin dokümante ettiği web-servis alan adı evds2'dir; key header içinde gönderilir.
  // Seçilen dönemin ilk/son ayını kaçırmamak için başlangıcı birkaç ay geriye genişletiyoruz.
  const sd=new Date(startDate+"T00:00:00Z"); sd.setUTCDate(1); sd.setUTCMonth(sd.getUTCMonth()-2);
  const expanded=`${String(sd.getUTCDate()).padStart(2,"0")}-${String(sd.getUTCMonth()+1).padStart(2,"0")}-${sd.getUTCFullYear()}`;
  const [d,m,y]=expanded.split("-");
  const items=await evdsRows([series],y+"-"+m+"-"+d,endDate,key);
  const targetKey=Object.keys(items?.[0]||{}).find(k=>k.replace(/[._]/g,"").toUpperCase()===series.replace(/[._]/g,"").toUpperCase());
  const parseDate=(v:any)=>{
    const s=String(v||"").trim();
    let m=s.match(/^(\d{2})-(\d{2})-(\d{4})$/); if(m)return `${m[3]}-${m[2]}-${m[1]}`;
    m=s.match(/^(\d{4})-(\d{2})-(\d{2})/); if(m)return `${m[1]}-${m[2]}-${m[3]}`;
    // Aylık EVDS yanıtları bazen "2026-08" benzeri dönem alanı döndürür.
    m=s.match(/^(\d{4})[-/.](\d{1,2})$/); if(m)return `${m[1]}-${String(m[2]).padStart(2,"0")}-01`;
    return "";
  };
  const rows=(items||[]).map((x:any)=>{
    const candidates=[targetKey&&x?.[targetKey],x?.TP_TUKFIY2025_GENEL,x?.["TP.TUKFIY2025.GENEL"],x?.VALUE,x?.value];
    const raw=candidates.find(v=>v!==undefined&&v!==null&&v!=="");
    const num=Number(String(raw??"").replace(",","."));
    const date=parseDate(x?.Tarih||x?.DATE||x?.tarih||x?.Date||x?.YEAR_MONTH||x?.yearMonth||x?.YILAY);
    return {date,value:num};
  }).filter((x:any)=>x.date&&Number.isFinite(x.value)&&x.value>0).sort((a:any,b:any)=>a.date.localeCompare(b.date));
  if(rows.length<2) throw new Error("Seçilen aralık için yeterli TÜFE verisi yok");
  const beforeOrAt=(d:string)=>[...rows].reverse().find((x:any)=>x.date<=d)||rows[0];
  const afterOrAt=(d:string)=>rows.find((x:any)=>x.date>=d)||rows.at(-1);
  const first=beforeOrAt(startDate) || afterOrAt(startDate);
  const last=beforeOrAt(endDate);
  if(!first||!last||last.value<=0||first.value<=0)throw new Error("TÜFE dönem eşlemesi yapılamadı");
  return {series,start_date:first.date,end_date:last.date,start_value:first.value,end_value:last.value,percent_change:(last.value/first.value-1)*100,latest_date:rows.at(-1)?.date||last.date};
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get("TWELVE_DATA_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return json({ ok:false, error:"Supabase server ortamı hazır değil" }, 500);

    const auth = req.headers.get("authorization");
    const userId = jwtSub(auth);
    if (!userId) return json({ ok:false, error:"Oturum gerekli" }, 401);

    const u = new URL(req.url);
    let body: any = {};
    if (req.method === "POST") { try { body = await req.json(); } catch {} }
    const action = String(body.action || u.searchParams.get("action") || "quote").toLowerCase();
    const symbol = String(body.symbol || u.searchParams.get("symbol") || "NVDA").trim().toUpperCase().slice(0, 40);
    const interval = String(body.interval || u.searchParams.get("interval") || "1day");
    const exchange = String(body.exchange || u.searchParams.get("exchange") || "").trim().slice(0,30);
    const micCode = String(body.mic_code || u.searchParams.get("mic_code") || "").trim().toUpperCase().slice(0,12);
    const startDate = String(body.start_date || u.searchParams.get("start_date") || "").trim();
    const endDate = String(body.end_date || u.searchParams.get("end_date") || "").trim();
    const outputsize = Math.max(1, Math.min(5000, Number(body.outputsize || u.searchParams.get("outputsize") || 365)));
    if (action === "inflation") {
      const start = String(body.start_date || u.searchParams.get("start_date") || "");
      const end = String(body.end_date || u.searchParams.get("end_date") || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return json({ok:false,error:"Geçerli tarih aralığı gerekli"},400);
      try { const data=await evdsInflation(start,end); return json({ok:true,provider:"tcmb-evds",action,data,fetchedAt:new Date().toISOString(),cache:{hit:false,stale:false,scope:"provider"}}); }
      catch(e){ return json({ok:false,error:e instanceof Error?e.message:String(e)},502); }
    }
    const evdsAction=action==="deposit_rates"||action==="investment_benchmarks"||action==="housing_growth";
    if (!evdsAction && !apiKey) return json({ ok:false, error:"TWELVE_DATA_API_KEY bulunamadı" }, 500);
    if (!["quote","history","search","deposit_rates","investment_benchmarks","housing_growth"].includes(action)) return json({ok:false,error:"Geçersiz action"},400);
    if (!symbol) return json({ok:false,error:"Sembol gerekli"},400);
    if (!/^[A-Z0-9./:_ -]{1,40}$/.test(symbol)) return json({ok:false,error:"Geçersiz sembol"},400);
    if (!/^(1min|5min|15min|30min|45min|1h|2h|4h|8h|1day|1week|1month)$/.test(interval)) return json({ok:false,error:"Geçersiz interval"},400);

    const restHeaders = { "apikey": serviceKey, "Authorization": `Bearer ${serviceKey}`, "Content-Type":"application/json" };
    async function rpc(scope:string, limit:number) {
      const r=await fetch(`${supabaseUrl}/rest/v1/rpc/butcem_consume_market_rate`,{method:"POST",headers:restHeaders,body:JSON.stringify({p_scope:scope,p_limit:limit})});
      if(!r.ok) throw new Error("Rate limit tablosu hazır değil");
      return Boolean(await r.json());
    }
    if (!(await rpc(`user:${userId}`, 60))) return json({ok:false,error:"Çok hızlı istek. Biraz sonra tekrar dene.",retryAfter:60},429,{"Retry-After":"60"});

    if (action==="housing_growth") {
      const region=String(body.region||u.searchParams.get("region")||"TR").toUpperCase();
      if(!Object.hasOwn(housingRegions,region))return json({ok:false,error:"Geçersiz konut fiyat endeksi bölgesi"},400);
      if(!(await rpc("provider:evds:housing_growth",15)))return json({ok:false,error:"TCMB veri kotası dolu."},429,{"Retry-After":"60"});
      const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul"}).format(new Date());
      try {
        const data=await housingGrowth(region,today,Deno.env.get("EVDS_API_KEY"));
        return json({ok:true,provider:"tcmb-evds",action,data,fetchedAt:new Date().toISOString()});
      }catch{
        return json({ok:false,error:"TCMB konut fiyat endeksi alınamadı."},502);
      }
    }
    if (evdsAction) {
      const deposits=action==="deposit_rates";
      const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul"}).format(new Date());
      if (!(deposits?validRange:benchmarkRange)(startDate,endDate,today)) return json({ok:false,error:"Geçerli bir geçmiş TCMB tarih aralığı seç."},400);
      const cacheKey = action+":v1|"+startDate+"|"+endDate;
      const table = supabaseUrl+"/rest/v1/butcem_market_cache";
      const found=await fetch(table+"?cache_key=eq."+enc(cacheKey)+"&select=payload,expires_at&limit=1",{headers:restHeaders});
      const cached=found.ok?(await found.json())?.[0]:null;
      if(cached?.payload?.provider==="tcmb-evds"&&Date.parse(cached.expires_at)>Date.now()){
        return json({...cached.payload,cache:{hit:true,stale:false,scope:"shared",expiresAt:cached.expires_at}});
      }
      if(!(await rpc("provider:evds:"+action,15)))return json({ok:false,error:"TCMB veri kotası dolu. Bir dakika sonra tekrar dene."},429,{"Retry-After":"60"});
      try{
        const data=await (deposits?evdsDeposits:investmentBenchmarks)(startDate,endDate,Deno.env.get("EVDS_API_KEY"));
        const fetchedAt=new Date().toISOString(),expiresAt=new Date(Date.now()+6*60*60*1000).toISOString();
        const payload={ok:true,provider:"tcmb-evds",action,data,fetchedAt};
        const saved=(!("errors" in data)||Object.keys(data.errors).length===0)?await fetch(table+"?on_conflict=cache_key",{
          method:"POST",headers:{...restHeaders,"Prefer":"resolution=merge-duplicates"},
          body:JSON.stringify({cache_key:cacheKey,action:"history",symbol:deposits?"TCMB.TRY.DEPOSIT":"TCMB.INVESTMENT",interval:deposits?"1week":"1day",outputsize:5000,
            payload,provider:"tcmb-evds",fetched_at:fetchedAt,expires_at:expiresAt,updated_at:fetchedAt})
        }):null;
        if(saved&&!saved.ok)console.error("EVDS cache upsert failed",saved.status);
        return json({...payload,cache:{hit:false,stale:false,scope:"shared",expiresAt}});
      }catch(error){
        console.error("EVDS "+action+" request failed",error instanceof Error?error.message:"Unknown error");
        return json({ok:false,error:(deposits?"TCMB mevduat verisi":"TCMB tarihsel ölçüt verisi")+" alınamadı ve geçerli önbellek yok."},502);
      }
    }

    const cacheKey = `${action}|${symbol}|${interval}|${outputsize}|${exchange}|${micCode}|${startDate}|${endDate}`;
    const cacheUrl = `${supabaseUrl}/rest/v1/butcem_market_cache?cache_key=eq.${enc(cacheKey)}&select=payload,fetched_at,expires_at&limit=1`;
    const cr=await fetch(cacheUrl,{headers:restHeaders});
    const rows=cr.ok ? await cr.json() : [];
    const cached=rows?.[0] || null;
    const fresh=cached && new Date(cached.expires_at).getTime() > Date.now();
    if(fresh) return json({...cached.payload,cache:{hit:true,stale:false,scope:"shared",expiresAt:cached.expires_at}});

    // Protect Basic 8 plan: at most 7 provider cache-misses per minute globally.
    const providerAllowed = await rpc("provider:twelvedata", 7);
    if(!providerAllowed && cached) return json({...cached.payload,cache:{hit:true,stale:true,scope:"shared",expiresAt:cached.expires_at},warning:"Provider limiti nedeniyle son cache gösteriliyor"});
    if(!providerAllowed) return json({ok:false,error:"Piyasa veri kotası bu dakika dolu. Kısa süre sonra tekrar dene.",retryAfter:60},429,{"Retry-After":"60"});

    let endpoint="";
    const marketFilters=`${exchange?`&exchange=${enc(exchange)}`:""}${micCode?`&mic_code=${enc(micCode)}`:""}`;
    if(action==="quote") endpoint=`https://api.twelvedata.com/quote?symbol=${enc(symbol)}${marketFilters}&apikey=${apiKey}`;
    else if(action==="history") endpoint=`https://api.twelvedata.com/time_series?symbol=${enc(symbol)}&interval=${enc(interval)}&outputsize=${outputsize}&order=ASC${startDate?`&start_date=${enc(startDate)}`:""}${endDate?`&end_date=${enc(endDate)}`:""}${marketFilters}&apikey=${apiKey}`;
    else endpoint=`https://api.twelvedata.com/symbol_search?symbol=${enc(symbol)}&apikey=${apiKey}`;

    const td=await fetch(endpoint), data=await td.json();
    if(!td.ok || data?.status==="error") {
      if(cached) return json({...cached.payload,cache:{hit:true,stale:true,scope:"shared",expiresAt:cached.expires_at},warning:data?.message||"Provider hatası; cache gösteriliyor"});
      return json({ok:false,provider:"twelvedata",error:data?.message||"Twelve Data isteği başarısız",providerResponse:data},502);
    }
    const fetchedAt=new Date().toISOString();
    const payload={ok:true,provider:"twelvedata",action,symbol,fetchedAt,data};
    const ttlSec=action==="quote"?300:action==="search"?86400:86400;
    const expiresAt=new Date(Date.now()+ttlSec*1000).toISOString();
    const up=await fetch(`${supabaseUrl}/rest/v1/butcem_market_cache?on_conflict=cache_key`,{
      method:"POST",headers:{...restHeaders,"Prefer":"resolution=merge-duplicates"},
      body:JSON.stringify({cache_key:cacheKey,action,symbol,interval,outputsize,payload,provider:"twelvedata",fetched_at:fetchedAt,expires_at:expiresAt,updated_at:fetchedAt})
    });
    if(!up.ok) console.error("cache upsert failed", await up.text());
    return json({...payload,cache:{hit:false,stale:false,scope:"shared",expiresAt}},200,{"Cache-Control":"private, max-age=30"});
  } catch (error) {
    return json({ok:false,error:error instanceof Error?error.message:"Bilinmeyen hata"},500);
  }
});

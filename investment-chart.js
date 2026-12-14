"use strict";

const InvestmentChart=(()=>{
 const make=(tag,value)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;return el;};
 const svg=(tag,attrs)=>{const el=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 const money=new Intl.NumberFormat("tr-TR",{maximumFractionDigits:2});
 const modeLabels={nominal:"Nominal TL",real:"Reel TL",usd:"USD",gold:"Gram Altın",returns:"Getiri (%)"};
 const units={nominal:" TL",real:" TL",usd:" USD",gold:" g",returns:""};
 const short=new Intl.DateTimeFormat("tr-TR",{month:"short",year:"2-digit",timeZone:"UTC"});
 const full=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"numeric",year:"numeric",timeZone:"UTC"});
 const palette=["#008b72","#df7846","#5277bd","#a670ca","#8e7c42","#b24b62"];
 function render(host,results){
  host.replaceChildren();
  if(!results.length){host.append(make("p","Grafik için başarılı hesaplama gerekli."));return;}
  const data=results.map(({name,result},i)=>({name,visible:true,color:palette[i%palette.length],result,points:result.points}));
  if(!data.some(r=>r.points.length)){host.append(make("p","Grafik için yeterli değerleme yok."));return;}
  let mode="nominal";
  const percentage=new Intl.NumberFormat("tr-TR",{style:"percent",maximumFractionDigits:2});
  const value=n=>!Number.isFinite(n)?"Veri yok":mode==="returns"?percentage.format(n):money.format(n)+units[mode];
  const dates=[...new Set(data.flatMap(r=>r.points.map(p=>p.date)))].sort();
  for(const series of data)series.index=new Map(series.points.map(p=>[p.date,p]));
  let lo=0,hi=dates.length-1,active=0,selected=hi;
  const toolbar=make("div"),legend=make("div"),outputs=make("div"),readout=make("div");
  toolbar.className=legend.className="investment-controls";
  outputs.className="investment-axes";readout.className="investment-tooltip";
  const xLabel=make("output"),yLabel=make("output");xLabel.className="investment-x";yLabel.className="investment-y";
  xLabel.dataset.axis="date";yLabel.dataset.axis="value";
  const plot=svg("svg",{viewBox:"0 0 760 300",tabindex:"0",role:"group","aria-label":"Portföy grafiği. Ok tuşlarıyla tarih seç."});
  const seriesLabels=make("div");seriesLabels.className="investment-series-values";
  outputs.append(plot,xLabel,yLabel,seriesLabels);
  const capital=make("input");capital.type="checkbox";
  const capitalLabel=make("label","Anaparayı göster");capitalLabel.prepend(capital);
  const button=(parent,label,action)=>{const el=make("button",label);el.type="button";el.className="ghost";el.onclick=action;parent.append(el);return el;};
  for(const [label,months] of [["1 ay",1],["3 ay",3],["6 ay",6],["1 yıl",12],["3 yıl",36],["5 yıl",60],["Tümü",0]]){
   button(toolbar,label,()=>{
    hi=dates.length-1; const boundary=new Date(dates[hi]+"T00:00:00Z");boundary.setUTCMonth(boundary.getUTCMonth()-months);
    lo=months?Math.max(0,dates.findIndex(d=>Date.parse(d)>=boundary.getTime())):0;
    if(lo===hi)lo=Math.max(0,hi-1);selected=hi;draw();
   });
  }
  const move=offset=>{const width=hi-lo;lo=Math.max(0,Math.min(dates.length-1-width,lo+offset));hi=lo+width;selected=Math.max(lo,Math.min(hi,selected));draw();};
  button(toolbar,"Sola kaydır",()=>move(-Math.max(1,Math.floor((hi-lo)/4))));
  button(toolbar,"Sağa kaydır",()=>move(Math.max(1,Math.floor((hi-lo)/4))));
  button(toolbar,"Yakınlaştır",()=>{lo=Math.min(hi-1,lo+Math.max(1,Math.floor((hi-lo)/3)));selected=hi;draw();});
  button(toolbar,"Uzaklaştır",()=>{lo=Math.max(0,lo-Math.max(1,Math.floor((hi-lo)/2)));hi=Math.min(dates.length-1,hi+Math.max(1,Math.floor((hi-lo)/4)));draw();});
  button(toolbar,"Sıfırla",()=>{lo=0;hi=selected=dates.length-1;draw();});
  toolbar.append(capitalLabel);capital.onchange=draw;

  if(data.some(series=>series.result.metrics)){
   const modes=make("select"),modeLabel=make("label","Grafik ölçüsü ");
   for(const [key,name] of Object.entries(modeLabels)){
    const option=make("option",name);option.value=key;modes.append(option);
   }
   modes.setAttribute("aria-label","Grafik ölçüsü");
   modes.onchange=()=>{
    mode=modes.value;
    capital.disabled=mode==="returns";
    for(const series of data){
     if(mode==="returns"){
      series.points=(series.result.metrics?.nominal.points||[]).map(p=>({...p,value:p.twr,invested:null}));
     }else{
      series.points=series.result.metrics?.[mode].points||(mode==="nominal"?series.result.points:[]);
     }
     series.index=new Map(series.points.map(p=>[p.date,p]));
    }
    draw();
   };
   modeLabel.append(modes);toolbar.prepend(modeLabel);
  }
  const selectors=[];
  for(const [index,series] of data.entries()){
   const label=make("label",series.name),toggle=make("input");toggle.type="checkbox";toggle.checked=true;
   label.prepend(toggle);label.style.borderColor=series.color;legend.append(label);
   toggle.onchange=()=>{
    series.visible=toggle.checked;
    if(!data[active]?.visible)active=data.findIndex(r=>r.visible);
    draw();
   };
   selectors.push(button(legend,series.name+" · eksen",()=>{if(series.visible){active=index;draw();}}));
  }
  host.append(toolbar,legend,outputs,readout);
  function draw(){
   const visible=data.filter(r=>r.visible);
   selectors.forEach((b,i)=>{b.disabled=!data[i].visible;b.setAttribute("aria-pressed",String(i===active));});
   const minimum=Date.parse(dates[lo]),maximum=Date.parse(dates[hi]),span=Math.max(86400000,maximum-minimum);
   const slice=r=>r.points.filter(p=>p.date>=dates[lo]&&p.date<=dates[hi]);
   const showCapital=capital.checked&&mode!=="returns";
   const all=visible.flatMap(r=>slice(r).flatMap(p=>showCapital?[p.value,p.invested]:[p.value])).filter(Number.isFinite);
   if(!all.length){plot.replaceChildren();seriesLabels.replaceChildren();xLabel.textContent=yLabel.textContent="";readout.textContent="Bu aralıkta görünür veri yok.";return;}
   let low=Infinity,high=-Infinity;
   for(const amount of all){low=Math.min(low,amount);high=Math.max(high,amount);}
   const pad=Math.max(mode==="returns"?.005:mode==="gold"?.001:.01,(high-low)*.07);
   const bottom=mode==="returns"?low-pad:Math.max(0,low-pad),top=high+pad;
   const x=d=>54+(Date.parse(d)-minimum)*608/span,y=n=>266-(n-bottom)*246/(top-bottom);
   plot.replaceChildren();
   for(let i=0;i<5;i++){
    const amount=bottom+(top-bottom)*i/4, ypos=y(amount);
    plot.append(svg("line",{x1:54,x2:662,y1:ypos,y2:ypos,class:"investment-grid"}));
    const text=svg("text",{x:670,y:ypos+4});text.textContent=value(amount);plot.append(text);
    const tick=svg("text",{x:54+608*i/4,y:288,"text-anchor":i===0?"start":i===4?"end":"middle"});
    tick.textContent=short.format(new Date(minimum+(maximum-minimum)*i/4));plot.append(tick);
   }
   for(const series of visible){
    const points=slice(series);

    function line(key,dashed){
     let path="",continued=false;
     for(const point of points){
      if(!Number.isFinite(point[key])){continued=false;continue;}
      path+=(continued?"L":"M")+x(point.date)+","+y(point[key])+" ";
      continued=true;
     }
     const attrs={d:path,fill:"none",stroke:series.color,"stroke-width":2,
      "vector-effect":"non-scaling-stroke","data-investment":series.name};
     if(dashed)attrs["stroke-dasharray"]="4 3";
     plot.append(svg("path",attrs));
    }
    line("value",false);if(showCapital)line("invested",true);
   }
   const tracking=svg("g",{"data-tracking":""});
   plot.append(tracking);
   function track(index){
    selected=Math.max(lo,Math.min(hi,index));
    const day=dates[selected],points=visible.map(r=>[r,r.index.get(day)]).filter(([,p])=>p);
    const horizontal=data[active]?.index.get(day),hasHorizontal=Number.isFinite(horizontal?.value);
    tracking.replaceChildren(svg("line",{x1:x(day),x2:x(day),y1:20,y2:266,class:"investment-crosshair","data-crosshair":"vertical"}));
    if(hasHorizontal)tracking.append(svg("line",{x1:54,x2:662,y1:y(horizontal.value),y2:y(horizontal.value),class:"investment-crosshair","data-crosshair":"horizontal"}));
    for(const [r,p] of points)if(Number.isFinite(p.value))tracking.append(svg("circle",{cx:x(day),cy:y(p.value),r:4,fill:r.color}));

    seriesLabels.replaceChildren();
    const labeled=points.filter(([,p])=>Number.isFinite(p.value)).map(([r,p])=>({series:r,point:p,y:y(p.value)})).sort((a,b)=>a.y-b.y);
    yLabel.classList.toggle("investment-y-muted",labeled.length>1);
    if(labeled.length>1){
     const spacing=Math.min(23,240/(labeled.length-1));
     const positions=[];
     for(const [i,item] of labeled.entries())positions[i]=Math.max(20,item.y,(positions[i-1]??-Infinity)+spacing);
     for(let i=positions.length-1;i>=0;i--)positions[i]=Math.min(266,positions[i],(positions[i+1]??Infinity)-spacing);
     for(const [i,{series,point,y:actual}] of labeled.entries()){
      const label=make("output",value(point.value));
      label.dataset.seriesValue=series.name;label.title=series.name;label.style.color=series.color;
      label.style.top=(positions[i]/300*100)+"%";
      seriesLabels.append(label);
      tracking.append(svg("line",{x1:x(day),y1:actual,x2:662,y2:positions[i],stroke:series.color,
       "stroke-width":.8,"stroke-dasharray":"3 3","vector-effect":"non-scaling-stroke"}));
     }
    }
    xLabel.textContent=full.format(new Date(day));xLabel.style.left=(x(day)/760*100)+"%";
    yLabel.textContent=hasHorizontal?value(horizontal.value):"Fiyat yok";yLabel.style.top=((hasHorizontal?y(horizontal.value):20)/300*100)+"%";
    readout.replaceChildren(make("strong",xLabel.textContent));
    for(const r of visible){
     const p=r.index.get(day);
     
     const details=p&&Number.isFinite(p.value)?mode==="returns"?"Zaman ağırlıklı getiri "+value(p.value):
      value(p.value)+" · Anapara "+value(p.invested)+" · Net "+value(p.gain)+
      " · Basit anapara getirisi "+(Number.isFinite(p.return)?percentage.format(p.return):"—")+
      (p.benchmarkDate?" · Ölçüt gözlemi "+p.benchmarkDate:""):"Bu tarihte veri yok";
     const card=make("p",r.name+" · "+details);
     if(p?.quotes?.length===1){const q=p.quotes[0];card.append(document.createTextNode(" · "+q.symbol+" fiyat "+money.format(q.price??q.value)+(q.fx?" · Kur "+money.format(q.fx)+" ("+q.fxDate+")":"")));}
     readout.append(card);
    }
   }
   plot.onpointermove=plot.onpointerdown=event=>{
    const rect=plot.getBoundingClientRect(),time=minimum+((event.clientX-rect.left)/rect.width*760-54)*span/608;
    let left=lo,right=hi;
    while(left<right){const mid=(left+right)>>1;if(Date.parse(dates[mid])<time)left=mid+1;else right=mid;}
    track(left>lo&&Math.abs(Date.parse(dates[left-1])-time)<Math.abs(Date.parse(dates[left])-time)?left-1:left);
   };
   plot.onkeydown=event=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    track(event.key==="Home"?lo:event.key==="End"?hi:selected+(event.key==="ArrowLeft"?-1:1));
   };
   track(selected);
  }
  draw();
 }
 return {render};
})();

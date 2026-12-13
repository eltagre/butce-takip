const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {createCanvas}=require("@napi-rs/canvas");
const {createWorker}=require("tesseract.js");

test("Turkish thermal-style PNG and rotated PNG run through Tesseract and production receipt parsing", {timeout:120000}, async ()=>{
 const sandbox=vm.createContext({document:{createElement:()=>createCanvas(1,1)}});
 for(const file of ["receipt-parser.js","receipt-image.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),sandbox);
 }
 const tur=require("@tesseract.js-data/tur").langPath;
 const eng=require("@tesseract.js-data/eng").langPath;
 const scratch=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"butcem-ocr-"));
 let worker;
 try{
  for(const [language,dir] of [["tur",tur],["eng",eng]]){
   fs.copyFileSync(path.join(dir,language+".traineddata.gz"),path.join(scratch,language+".traineddata.gz"));
  }
  worker=await createWorker("tur+eng",1,{langPath:scratch,cacheMethod:"none"});
  const motor={
   setParameters:parameters=>worker.setParameters(parameters),
   recognize:canvas=>worker.recognize(canvas.toBuffer("image/png"))
  };
  const fixture=createCanvas(950,390);
  const context=fixture.getContext("2d");
  const paper=context.createLinearGradient(0,0,950,0);
  paper.addColorStop(0,"#b6b0a1");paper.addColorStop(.72,"#f5f2e9");paper.addColorStop(1,"#ded7c9");
  context.fillStyle=paper;context.fillRect(0,0,950,390);
  context.fillStyle="#242322";context.font="34px monospace";
  const lines=["MİGROS","TARİH 26.11.2026","2 x 45,00","SÜT       45,00","ELMA      20,00","TOPLAM   110,00","NAKİT    110,00"];
  lines.forEach((line,index)=>context.fillText(line,42,46+index*47));
  for(const turn of [0,2]){
   const image=turn?sandbox.rotateReceipt(fixture,turn):fixture;
   const result=await sandbox.recognizeReceipt(motor,image,"contrast",true);
   const parsed=sandbox.parseReceipt(result.data.text);
   const summary=sandbox.receiptSummary(parsed.products,parsed.discounts,parsed.total);
   assert.equal(parsed.store,"Migros",result.data.text);
   assert.equal(summary.valid,true,result.data.text);
   assert.deepEqual(Array.from(parsed.products,row=>[row.name,row.quantity,row.unitPrice,row.gross]),
    [["SÜT",2,4500,9000],["ELMA",1,2000,2000]],result.data.text);
  }
 }finally{
  if(worker)await worker.terminate();
  fs.rmSync(scratch,{recursive:true,force:true});
 }
});

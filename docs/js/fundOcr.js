import {digest} from "./ocrVersion.js";

// Use a classic worker so the self-contained file also works from a file: origin.
let cached;
async function loadWorker(signal) {
  const embedded=document.getElementById("fund-ocr-data");
  let bytes=cached;
  if(!bytes&&embedded)bytes=Uint8Array.from(atob(embedded.textContent),ch=>ch.charCodeAt(0));
  else if(!bytes){
    const response=await fetch("./ocr/reader.bin?v="+digest.slice(0,12),{signal,credentials:"omit",mode:"same-origin"});
    if(!response.ok)throw Error("识别组件暂时无法下载，请稍后重试。");
    bytes=new Uint8Array(await response.arrayBuffer());
  }
  if(globalThis.crypto?.subtle){
    const hash=await crypto.subtle.digest("SHA-256",bytes);
    if(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")!==digest)
      throw Error("识别组件版本不一致，请刷新后重试。");
  }
  cached=bytes;
  const pack=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  signal.throwIfAborted();
  const url=URL.createObjectURL(new Blob([new Uint8Array(pack,8,new DataView(pack).getUint32(0,true)-8)],{type:"text/javascript"}));
  let worker;
  try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
  function send(data,transfer){
    return new Promise((resolve,reject)=>{
      signal.throwIfAborted();
      const abort=()=>done(null,signal.reason);
      const timer=setTimeout(()=>done(null,Error("识别超时，请裁剪图片后分次导入。")),45000);
      function done(value,err){
        clearTimeout(timer);
        signal.removeEventListener("abort",abort);
        if(err)reject(err);else resolve(value);
      }
      signal.addEventListener("abort",abort,{once:true});
      worker.onerror=e=>done(null,Error("无法启动本机识别，请使用新版浏览器。"));
      worker.onmessage=e=>e.data.error?done(null,Error("识别失败，请尝试裁剪后重新导入。")):done(e.data);
      worker.postMessage(data,transfer);
    });
  }
  try{await send({pack},[pack]);}
  catch(e){worker.terminate();throw e;}
  return {scan:image=>send({image},[image.data.buffer]),close:()=>worker.terminate()};
}

export async function scanFiles(files,signal,report){
  report("加载本机中文识别组件…");
  for(const file of files){
    const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
    const ascii=String.fromCharCode(...b);
    if(!(b[0]===255&&b[1]===216&&b[2]===255)&&!(b[0]===137&&ascii.slice(1,4)==="PNG")&&
       !(ascii.startsWith("RIFF")&&ascii.endsWith("WEBP")))throw Error("图片格式与内容不符，请保存成 PNG、JPG 或 WebP。");
  }
  const worker=await loadWorker(signal);
  const results=[];
  try{
    for(const file of files){
      signal.throwIfAborted();
      const img=await createImageBitmap(file);
      try{
        if(img.width*img.height>26000000||img.width<80||img.height<40)throw Error("图片尺寸不适合识别，请裁剪后重试。");
        const long=img.height>img.width*2.8;
        const scale=Math.min((long?1260:960)/img.width,2.5,13000/img.height);
        const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
        canvas.width=Math.round(img.width*scale);
        canvas.height=Math.round(img.height*scale);
        ctx.fillStyle="#fff";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        // Limit WASM peak memory on long screenshots. Overlap protects characters at seams.
        const words=[],height=canvas.height,width=canvas.width;
        for(let top=0;top<height;top+=2000){
          signal.throwIfAborted();
          const start=Math.max(0,top-180),end=Math.min(height,top+2180);
          report("正在识别第 "+(results.length+1)+" / "+files.length+" 张 · "+Math.round(top/height*100)+"%");
          const image=ctx.getImageData(0,start,width,end-start);
          if(long){
            // Keep faint red/green signs separate from light separators. Detect a blue header
            // from the background, so a cropped list never loses its first rows.
            const d=image.data;
            const header=!start&&d[2]>160&&d[2]-d[0]>80?Math.round(width*.5):0;
            for(let i=0;i<d.length;i+=4){
              const v=i<header*width*4?255-Math.max(0,Math.min(255,(d[i]-60)*2)):
                Math.min(d[i],d[i+1],d[i+2])<172?0:255;
              d[i]=d[i+1]=d[i+2]=v;
            }
          }
          const block=await worker.scan(image);
          for(const word of block.words){
            word.rect.top+=start;word.rect.bottom+=start;
            const y=(word.rect.top+word.rect.bottom)/2;
            if(y>=top&&y<top+2000)words.push(word);
          }
        }
        // A separate smaller pass prevents large, white-on-blue balances from
        // swallowing the thousands separator. Never use it to change a holding.
        let headerWords;
        if(long&&words.some(w=>w.rect.top<width*.4&&/总|金额/.test(w.text))&&
           ctx.getImageData(0,0,1,1).data[2]-ctx.getImageData(0,0,1,1).data[0]>80){
          const top=document.createElement("canvas");
          top.width=1080;top.height=Math.round(top.width*.48);
          const c=top.getContext("2d");
          c.drawImage(img,0,0,top.width,top.width*img.height/img.width);
          const image=c.getImageData(0,0,top.width,top.height),d=image.data;
          for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=255-Math.max(0,Math.min(255,(d[i]-60)*2));
          headerWords=(await worker.scan(image)).words;
        }
        results.push({words,width,height,headerWords});
        canvas.width=1;
      }finally{img.close();}
    }
  }finally{worker.close();}
  return results;
}

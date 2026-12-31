// Read only worksheet values. Do not follow external relationships, run formulas or unpack arbitrary members.
function entries(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const short=i=>data.getUint16(i,true),long=i=>data.getUint32(i,true);
  let end=bytes.length-22;
  while(end>=0&&end>=bytes.length-65557&&long(end)!==0x06054b50)end--;
  if(end<0||end<bytes.length-65557||short(end+10)>1000)throw Error("请使用未加密的小型 XLSX 文件。");
  let pos=long(end+16);
  const list=new Map(),decoder=new TextDecoder();
  for(let n=0;n<short(end+10);n++){
    if(long(pos)!==0x02014b50||short(pos+8)&1)throw Error("工作簿已加密或损坏。");
    const name=decoder.decode(bytes.subarray(pos+46,pos+46+short(pos+28)));
    const start=long(pos+42);
    if(long(start)!==0x04034b50||list.has(name))throw Error("工作簿格式有误。");
    const offset=start+30+short(start+26)+short(start+28);
    list.set(name,{bytes:bytes.subarray(offset,offset+long(pos+20)),size:long(pos+24),method:short(pos+10)});
    pos+=46+short(pos+28)+short(pos+30)+short(pos+32);
  }
  return list;
}

async function xml(file){
  const max=3*1024*1024;
  if(!file||file.size>max||![0,8].includes(file.method))throw Error("无法读取工作表，请另存为 CSV。");
  let bytes=file.bytes;
  if(file.method===8){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const reader=stream.getReader();
    bytes=new Uint8Array(file.size);
    let offset=0;
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        bytes.set(value,offset);offset+=value.length;
      }
    }finally{await reader.cancel();}
    if(offset!==file.size)throw Error("表格数据不完整。");
  }
  if(bytes.length!==file.size)throw Error("表格长度不匹配。");
  const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("请另存为纯数据表格。");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector("parsererror"))throw Error("无法解析工作簿。");
  return doc;
}

const nodes=(el,name)=>Array.from(el.getElementsByTagNameNS("*",name));
const string=cell=>nodes(cell,"t").map(node=>node.textContent).join("");
export async function firstSheet(bytes){
  const files=entries(bytes);
  const book=await xml(files.get("xl/workbook.xml"));
  const sheet=nodes(book,"sheet").find(s=>!["hidden","veryHidden"].includes(s.getAttribute("state")));
  const id=sheet?.getAttribute("r:id")||Array.from(sheet?.attributes||[]).find(a=>a.localName==="id")?.value;
  const links=await xml(files.get("xl/_rels/workbook.xml.rels"));
  const target=nodes(links,"Relationship").find(r=>r.getAttribute("Id")===id)?.getAttribute("Target")||"";
  const name=target.startsWith("/")?target.slice(1):"xl/"+target;
  if(!/^xl\/worksheets\/[^/]+\.xml$/.test(name))throw Error("没有可读取的工作表。");
  const shared=files.get("xl/sharedStrings.xml");
  const strings=shared?nodes(await xml(shared),"si").map(string):[];
  const rows=nodes(await xml(files.get(name)),"row");
  if(rows.length>500)throw Error("工作表过长，请仅保留基金记录。");
  return rows.map(row=>{
    const out=[];
    for(const cell of nodes(row,"c")){
      const ref=(cell.getAttribute("r")||"").match(/^[A-Z]+/)?.[0];
      const column=ref?[...ref].reduce((x,ch)=>26*x+ch.charCodeAt(0)-64,0)-1:out.length;
      if(column>=80)throw Error("表格超过 80 列，请精简后重试。");
      const kind=cell.getAttribute("t"),value=nodes(cell,"v")[0]?.textContent||"";
      if(nodes(cell,"f").length||kind==="e")throw Error("首张表含公式或错误值，请复制为数值后导入。");
      out[column]=kind==="s"?strings[Number(value)]:kind==="inlineStr"?string(cell):value;
    }
    return out;
  });
}

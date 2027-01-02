// A short-lived, per-tab working copy. Keep previews out of the permanent book.
// Never serialize File objects, image URLs, restored JSON, or verification flags.
const lifetime=6*60*60*1000;
export function importSession(privateFile,storage=()=>sessionStorage,now=Date.now){
  const key="gfr_import_v1"+(privateFile?"_personal":"");
  function clear(){
    try{storage().removeItem(key);}catch{/* The original book is independent. */}
  }
  function read(){
    try{
      const saved=JSON.parse(storage().getItem(key));
      if(!saved)return null;
      if(!Number.isSafeInteger(saved.time)||saved.time>now()||now()-saved.time>=lifetime||
        !Array.isArray(saved.rows)||!saved.rows.length||saved.rows.length>200||
        saved.rows.some(row=>!row||typeof row!=="object"||typeof row.use!=="boolean"||
          !["name","code","group","amount","gain","yesterday"].every(k=>typeof row[k]==="string"))){
        clear();return null;
      }
      return saved;
    }catch{return null;}
  }
  function write(items,image,target,missed,ambiguous=false){
    const rows=items.map(({draft:{name,code,group,amount,gain,yesterday},use,empty})=>
      ({name,code,group,amount,gain,yesterday,use,empty}));
    try{
      storage().setItem(key,JSON.stringify({time:now(),rows,image,target,missed,ambiguous}));
      return true;
    }catch{clear();return false;}
  }
  return {clear,read,write};
}

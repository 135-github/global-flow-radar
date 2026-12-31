import {emptyBook,readBook} from "../fundBook.js";

// Keep the exact bytes we read: a second window may have saved a newer list.
// The personal file and public page must never read one another's key.
export function fundStore(seed,getStorage=()=>localStorage,edition="") {
  const key="gfr_fund_book_v1"+(seed?"_personal"+(edition==="v30"?"_v30":""):"");
  let loaded=false, invalid=false, original;
  const fallback=()=>seed?readBook(seed):emptyBook();
  function read(){
    loaded=false;
    try {
      original=getStorage().getItem(key);
      loaded=true;
    } catch {
      return {book:fallback(),warning:"本机存储不可读。已暂停写入，请检查浏览器权限后重试。"};
    }
    invalid=false;
    try {return {book:original===null?fallback():readBook(original),warning:""};}
    catch {
      invalid=true;
      return {book:fallback(),warning:"已保存的清单格式有误，原始数据已保留。请导入有效的备份后再编辑。"};
    }
  }
  function write(next,{importing=false}={}){
    const checked=readBook(JSON.stringify(next));
    if(!loaded)throw Error("尚未读到本机清单，请先重新读取。");
    if(invalid&&!importing)throw Error("原清单格式有误。请先导入有效备份，避免覆盖原清单。");
    let same;
    try {
      const storage=getStorage();
      same=storage.getItem(key)===original;
      if(same){
        if(invalid)storage.setItem(key+"_recovery_"+Date.now(),original);
        const json=JSON.stringify(checked);
        storage.setItem(key,json);
        original=json;
        invalid=false;
      }
    } catch {throw Error("本机保存失败，原清单未变。请检查浏览器的存储权限和剩余空间。");}
    if(!same)throw Object.assign(Error("另一页面已更新清单。本次没有覆盖，请重新读取后再修改。"),{conflict:true});
    return checked;
  }
  return {key,read,write,changed:raw=>!loaded||raw!==original};
}

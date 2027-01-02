import {emptyBook,normalizeBook,readBook,today,trackPositions} from "../fundBook.js";

// Keep the exact bytes we read: a second window may have saved a newer list.
// The personal file and public page must never read one another's key.
export function fundStore(seed,getStorage=()=>localStorage,edition="") {
  const key="gfr_fund_book_v1"+(seed?"_personal"+(edition==="v30"?"_v30":""):"");
  const metaKey=key+"_backup_meta";
  let loaded=false, invalid=false, original;
  const fallback=()=>seed?readBook(seed):emptyBook();
  function metaStorage(){
    try{
      const s=getStorage();
      if(!s||typeof s.getItem!=="function"||typeof s.setItem!=="function")return null;
      if(s.getItem("__gfr_meta_probe__")!==null)return null;
      return s;
    }catch{return null;}
  }
  function readMeta(){
    const s=metaStorage();
    if(!s)return {};
    try{
      const raw=s.getItem(metaKey);
      const parsed=raw?JSON.parse(raw):null;
      return parsed&&typeof parsed==="object"?parsed:{};
    }catch{return {};}
  }
  function writeMeta(patch){
    const s=metaStorage();
    if(!s)return {};
    try{
      const next={...readMeta(),...patch};
      s.setItem(metaKey,JSON.stringify(next));
      return next;
    }catch{return {};}
  }
  function backupStatus(now=Date.now()){
    const m=readMeta();
    const lastBackupAt=Number.isFinite(m.lastBackupAt)?m.lastBackupAt:null;
    const lastBackupDay=typeof m.lastBackupDay==="string"?m.lastBackupDay:null;
    const lastModifiedAt=Number.isFinite(m.lastModifiedAt)?m.lastModifiedAt:null;
    const dirty=Boolean(lastModifiedAt&&(!lastBackupAt||lastModifiedAt>lastBackupAt));
    const daysSince=lastBackupAt!=null?Math.max(0,Math.floor((now-lastBackupAt)/86400000)):null;
    return {lastBackupAt,lastBackupDay,lastModifiedAt,dirty,daysSince};
  }
  function markBackedUp(at=Date.now(),day=today()){
    writeMeta({lastBackupAt:at,lastBackupDay:day});
    return backupStatus(at);
  }
  // The rollback and the new ledger share one atomic localStorage write. Only
  // the canonical book is returned to export/snapshot callers. Never nest undo.
  function previous(){
    if(!loaded||invalid||!original)return null;
    try{
      const {importUndo}=JSON.parse(original);
      if(importUndo?.version===1)return normalizeBook(importUndo);
    }catch{/* A damaged recovery copy cannot be applied to a healthy book. */}
    return null;
  }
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
  // Do not export a fallback, an obsolete tab, or private undo history as a current backup.
  function assertCurrent(){
    if(!loaded||invalid)throw Error("本机清单未能正常读取，已暂停导出。请先重新读取或恢复备份。");
    let raw;
    try{raw=getStorage().getItem(key);}
    catch{throw Error("无法核对本机清单，请检查浏览器存储权限后重试。");}
    if(raw!==original)throw Object.assign(Error("另一页面已更新清单，请重新读取后再导出。"),{conflict:true});
  }
  function exportJSON(){
    assertCurrent();
    return JSON.stringify(original===null?fallback():readBook(original));
  }
  function write(next,{importing=false,checkpoint=false,track=false}={}){
    let checked=normalizeBook(next);
    if(!loaded)throw Error("尚未读到本机清单，请先重新读取。");
    if(invalid&&!importing)throw Error("原清单格式有误。请先导入有效备份，避免覆盖原清单。");
    let same;
    try {
      const storage=getStorage();
      same=storage.getItem(key)===original;
      if(same){
        if(invalid)storage.setItem(key+"_recovery_"+Date.now(),original);
        const before=(checkpoint||track)&&!invalid?(original===null?fallback():readBook(original)):null;
        const undo=checkpoint?before:null;
        if(track&&before&&!importing)checked=trackPositions(before,checked);
        const json=JSON.stringify(undo?{...checked,importUndo:undo}:checked);
        if(storage.getItem(key)!==original)throw Object.assign(Error("另一页面已更新清单，请重新读取。"),{conflict:true});
        storage.setItem(key,json);
        if(storage.getItem(key)!==json)throw Object.assign(Error("保存后无法核对清单，请重新读取。"),{conflict:true});
        original=json;
        invalid=false;
        writeMeta({lastModifiedAt:Date.now()});
      }
    } catch(error){
      if(error.conflict)throw error;
      throw Error("本机保存未完成，请检查浏览器权限和剩余空间，重新读取后核对。");
    }
    if(!same)throw Object.assign(Error("另一页面已更新清单。本次没有覆盖，请重新读取后再修改。"),{conflict:true});
    return checked;
  }
  return {key,read,write,previous,assertCurrent,exportJSON,backupStatus,markBackedUp,changed:raw=>!loaded||raw!==original};
}

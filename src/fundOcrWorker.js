import {createOCREngine} from "tesseract-wasm";

let engine;
self.onmessage=async ({data})=>{
  try {
    if(data.pack){
      const p=data.pack, view=new DataView(p);
      const begin=view.getUint32(0,true), model=view.getUint32(4,true);
      engine=await createOCREngine({wasmBinary:new Uint8Array(p,begin,model-begin)});
      engine.loadModel(new Uint8Array(p,model));
      engine.setVariable("tessedit_pageseg_mode","6");
      self.postMessage({ready:true});
    }else{
      const {image}=data;
      engine.loadImage(image);
      const words=engine.getTextBoxes("word");
      engine.clearImage();
      self.postMessage({words});
    }
  }catch(error){self.postMessage({error:error.message});}
};

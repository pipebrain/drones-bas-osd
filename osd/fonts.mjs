import { presets } from './presets.mjs';

export const fontNames = {
  default:'Default',bold:'Bold',large:'Large',extra_large:'Extra Large',
  betaflight:'Betaflight',digital:'Digital',clarity:'Clarity',vision:'Vision',
  impact:'Impact',impact_mini:'Impact Mini',FBsmallone:'FB Small One'
};
const headers = ['MAX7456','FBOSD_SMALL'];
const invalid = () => new Error('Expected a complete MAX7456 or FBOSD_SMALL font.');

export function packFont(source) {
  const [header,...bytes]=source.trim().split(/\r?\n/);
  if (!headers.includes(header) || bytes.length!==16384 || bytes.some(b=>!/^[01]{8}$/.test(b))) throw invalid();
  return header+','+btoa(bytes.map(b=>String.fromCharCode(parseInt(b,2))).join(''));
}

export function validateFont(id) {
  if (typeof id==='string' && Object.hasOwn(presets,id)) return id;
  if (typeof id!=='string' || id.length>21900) throw invalid();
  const start=id.indexOf(',');
  if (!headers.includes(id.slice(0,start)) || !/^[A-Za-z0-9+/]{21846}==$/.test(id.slice(start+1))) throw invalid();
  return id;
}

function unpack(id) {
  const [header,data]=(Object.hasOwn(presets,id) ? presets[id] : validateFont(id)).split(',');
  return {header,bytes:atob(data)};
}
export function fontText(id) {
  const {header,bytes}=unpack(id);
  return header+'\n'+Array.from(bytes,c=>c.charCodeAt(0).toString(2).padStart(8,'0')).join('\n');
}

// A standard tile has 54 bytes of pixels and ten padding bytes. The small
// framebuffer format encodes four possible sizes in its first tile.
export function decodeFont(id) {
  const {header,bytes}=unpack(id);
  const small=header==='FBOSD_SMALL';
  const width=small?8:12, height=small?12:18;
  const tiles=Array.from({length:256},(_,code)=>{
    const compact=small && code<160;
    const mode=(bytes.charCodeAt(code>>2) >> ((code&3)*2)) & 3;
    const w=compact?8:12, h=compact?12:18;
    const stride=compact && (mode&2)?16:w;
    const lines=compact && !(mode&1)?8:h;
    const colors=new Uint8Array(w*h);
    if (!(small && code===0)) {
      for (let y=0;y<lines;y++) for (let x=0;x<w;x++) {
        const p=y*stride+x;
        const bits=(bytes.charCodeAt(64*code+(p>>2)) >> (6-2*(p&3))) & 3;
        colors[y*w+x]=bits&1 ? 0 : bits===2 ? 2 : 1;
      }
    }
    return {w,h,colors};
  });
  return {width,height,tiles,header};
}

/** Content signatures, shared by every import boundary. Extensions are never trusted. */
export function mediaSignature(bytes:Uint8Array,mime:string):boolean {
 const at=(s:number[],offset=0)=>s.every((v,i)=>bytes[i+offset]===v);
 const ascii=(start:number,n:number)=>String.fromCharCode(...bytes.slice(start,start+n));
 switch(mime){
 case 'image/png':return at([137,80,78,71,13,10,26,10]);
 case 'image/jpeg':return at([255,216,255]);
 case 'image/webp':return ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP';
 case 'video/mp4':case 'audio/mp4':return ascii(4,4)==='ftyp';
 case 'audio/wav':return ascii(0,4)==='RIFF'&&ascii(8,4)==='WAVE';
 case 'audio/mpeg':return ascii(0,3)==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224);
 default:return false;
 }
}

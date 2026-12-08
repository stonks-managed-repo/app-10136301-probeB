/* Minimal TON BOC payload decoder (plain transfers + jetton transfer bodies).
   Used by the page to self-verify the transaction bytecode and by the local proof harness. */
(function(global){
  function b64ToBytes(b64){
    var bin = atob(b64.replace(/-/g,'+').replace(/_/g,'/'));
    var out = new Array(bin.length);
    for (var i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i);
    return out;
  }
  function bytesToHex(bytes){
    var s=''; for (var i=0;i<bytes.length;i++){ var h=bytes[i].toString(16); s += h.length===1?'0'+h:h; } return s;
  }
  function BR(bytes, bitLen){
    this.b = bytes; this.n = (bitLen===undefined)? bytes.length*8 : bitLen; this.p=0;
  }
  BR.prototype.left = function(){ return this.n-this.p; };
  BR.prototype.rd = function(k){
    if (this.p + k > this.n) throw new Error('eof');
    var v = 0;
    for (var i=0;i<k;i++){
      var bit = (this.b[(this.p>>3)] >> (7-(this.p&7))) & 1;
      v = v*2 + bit; this.p++;
    }
    return v;
  };
  BR.prototype.rdBig = function(k){
    var v = 0n;
    for (var i=0;i<k;i++){
      var bit = (this.b[(this.p>>3)] >> (7-(this.p&7))) & 1;
      v = (v<<1n) + BigInt(bit); this.p++;
    }
    return v;
  };
  BR.prototype.bytesN = function(k){
    var out=[]; for (var i=0;i<k;i++) out.push(this.rd(8)); return out;
  };
  function readAddr(br){
    var t = br.rd(2);
    if (t === 0) return null;                    // addr_none
    if (t === 2){                                 // addr_std
      br.rd(1);                                   // anycast
      var wc = br.rd(8); if (wc >= 128) wc -= 256;
      var h = br.bytesN(32);
      return {wc: wc, hash: h};
    }
    if (t === 1){ var ln = br.rd(9); br.bytesN(Math.ceil(ln/8)); return {external:true}; }
    var len = br.rd(9); var wc2 = br.rd(32); br.bytesN(Math.ceil(len/8)); return {var:true};
  }
  function readCoins(br){ var n = br.rd(4); return br.rdBig(n*8); }
  function rawToFriendly(wc, hashBytes){
    try { return new TonWeb.Address(wc + ':' + bytesToHex(hashBytes)).toString(true,true,true); }
    catch(e){ return wc + ':' + bytesToHex(hashBytes); }
  }
  function cellBits(cell){
    var arr = cell.bits.array; var a = Array.from(arr);
    var used = (typeof cell.bits.getUsedBits === 'function') ? cell.bits.getUsedBits() : a.length*8;
    return {a:a, used:used};
  }
  function tryIntMsg(cell){
    var cb = cellBits(cell), br = new BR(cb.a, cb.used);
    try {
      if (br.rd(1) !== 0) return null;           // int_msg_info$0
      br.rd(3);                                   // ihr_disabled, bounce, bounced
      var src = readAddr(br);
      var dst = readAddr(br);
      if (!dst || dst.hash === undefined) return null;
      var value = readCoins(br);
      return {src:src, dst:dst, amount:value};
    } catch(e){ return null; }
  }
  function tryJettonBody(cell){
    var cb = cellBits(cell), br = new BR(cb.a, cb.used);
    try {
      if (br.rd(32) !== 0xf8a7ea5) return null;
      var qid = br.rdBig(64);
      var amount = readCoins(br);
      var dest = readAddr(br);
      var resp = readAddr(br);
      var fwd = readCoins(br);
      return {op:'jetton_transfer', queryId:qid.toString(), amount:amount.toString(),
              dest: dest && dest.hash ? rawToFriendly(dest.wc,dest.hash) : null,
              response: resp && resp.hash ? rawToFriendly(resp.wc,resp.hash) : null,
              forwardTon: fwd.toString()};
    } catch(e){ return null; }
  }
  function walk(cell, out, depth){
    if (!cell || depth > 12) return;
    var im = tryIntMsg(cell);
    if (im){
      im.dest = rawToFriendly(im.dst.wc, im.dst.hash);
      im.amountTon = (Number(im.amount)/1e9).toFixed(9);
      im.amount = im.amount.toString();
      delete im.dst; delete im.src;
      out.transfers.push(im);
    }
    var jb = tryJettonBody(cell);
    if (jb) out.jettons.push(jb);
    var refs = cell.refs || [];
    for (var i=0;i<refs.length;i++) walk(refs[i], out, depth+1);
  }
  global.__decodeBoc = function(input){
    var bytes;
    if (/^[0-9a-fA-F]+$/.test(input) && input.length % 2 === 0) bytes = input.match(/../g).map(function(h){return parseInt(h,16);});
    else bytes = b64ToBytes(input);
    var cells = TonWeb.boc.Cell.fromBoc(bytesToHex(bytes));
    var out = {transfers:[], jettons:[]};
    for (var i=0;i<cells.length;i++) walk(cells[i], out, 0);
    // de-dup identical transfers (root + nested may repeat)
    var seen = {};
    out.transfers = out.transfers.filter(function(t){ var k=t.dest+':'+t.amount; if(seen[k]) return false; seen[k]=1; return true; });
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import test from 'node:test';
const scope={Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(alg,bytes)=>createHash(alg).update(bytes).digest(),base64Encode:b=>b.toString('base64')}};
vm.runInNewContext(readFileSync('apps-script/stories.gs','utf8'),scope);
const blob=(str)=>({getBytes(){return Buffer.from(str)},setName(){return this},setContentType(){return this}});
const folder=()=>({
  files:[],
  getFilesByName(){let i=0;return {hasNext:()=>i<this.files.length,next:()=>this.files[i++]};},
  createFile(b){const file={getBlob:()=>b,getSize:()=>b.getBytes().length};this.files.push(file);return file;}
});
test('Incoming, retry, early archive and conflicting bytes',()=>{
  const incoming=folder(), archive=folder();
  const deliver=data=>scope.ensureFile_(incoming,archive,'story.json',blob(data),'application/json');
  deliver('abc');deliver('abc');
  assert.equal(incoming.files.length,1);
  archive.files.push(incoming.files.pop());deliver('abc');
  assert.equal(incoming.files.length,0);
  assert.throws(()=>deliver('bad'),/checksum mismatch/);
  incoming.files.push(archive.files[0]);
  assert.throws(()=>deliver('abc'),/Multiple Drive copies/);
});

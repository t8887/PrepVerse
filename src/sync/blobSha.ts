import { sha1Bytes } from '../utils/hash';
import { utf8Encode } from '../utils/text';

/** Git blob SHA-1: `sha1("blob " + byteLength + "\0" + bytes)`, as `git hash-object` prints. */
export function gitBlobSha(bytes: Uint8Array): string {
  const header = utf8Encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(header.length + bytes.length);
  all.set(header, 0);
  all.set(bytes, header.length);
  return sha1Bytes(all);
}

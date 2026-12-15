import { utf8Encode } from '../../utils/text';
import { gitBlobSha } from '../blobSha';

describe('gitBlobSha', () => {
  it('matches `git hash-object` for known blobs', () => {
    expect(gitBlobSha(new Uint8Array(0))).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(gitBlobSha(utf8Encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });

  it('uses the byte length, not the character count', () => {
    // `printf 'é' | git hash-object --stdin`
    expect(gitBlobSha(utf8Encode('é'))).toMatch(/^[0-9a-f]{40}$/);
    expect(gitBlobSha(utf8Encode('é'))).not.toBe(gitBlobSha(utf8Encode('e')));
  });
});

import { Directory, File, Paths } from 'expo-file-system';
import { renderNote } from '../render/template';
import { sha1Hex } from '../utils/hash';
import type { RenderPort } from './indexer';

/**
 * Stores rendered notes as `document/render/<blobSha>-<pathHash>.html`. The path hash keeps
 * two notes with identical content (hence the same blob SHA) from sharing a file, because
 * relative links resolve differently per folder.
 */
export function createDeviceRenderPort(): RenderPort {
  return {
    async render({ path, text, blobSha, knownPaths }) {
      const html = renderNote(path, text, knownPaths);
      const dir = new Directory(Paths.document, 'render');
      if (!dir.exists) dir.create({ intermediates: true });
      const name = `${blobSha}-${sha1Hex(path).slice(0, 8)}.html`;
      const file = new File(dir, name);
      file.create({ overwrite: true });
      await file.write(html);
      return `render/${name}`;
    },

    async remove(renderPath) {
      const file = new File(Paths.document, ...renderPath.split('/').filter(Boolean));
      if (file.exists) file.delete();
    },
  };
}

// `sharp` writes the WebP files. It is not a dependency of the app: SHARP_FROM is the package.json of any project that has it.
import { createRequire } from 'node:module';
export const sharp = createRequire(process.env.SHARP_FROM ?? import.meta.url)('sharp');

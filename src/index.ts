/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

export { CacheFile } from './cache-file';
export { FileProvider } from './file-provider';
export {
    FileProviderAlias,
    FilesystemType,
    ImageDriver,
    ImageFormat,
    ImageOperation,
    MediaType,
    Visibility,
} from './file-provider.enums';
export { FileProviderError } from './file-provider.errors';
export {
    type ICacheFileOptions,
    type IFileProviderOptions,
    type IFilesystemConfig,
    type IImageOperation,
    type IListEntry,
    type ILocalFilesystemConfig,
    type IS3FilesystemConfig,
} from './file-provider.interfaces';
export { ImageProcessor } from './image-processor';
export { ImageProcessorError } from './image-processor.errors';
// The error of flystorage for a path that leaves the root of its filesystem — the `cause` of the error an operation
// raises then: re-exported for an `instanceof` on the class the provider itself is built on.
export { PathTraversalDetected } from '@flystorage/file-storage';

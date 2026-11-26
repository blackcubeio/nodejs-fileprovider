/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { FlystorageError } from '@flystorage/file-storage';

/**
 * The error the package raises itself: no filesystem configured, unknown alias, unknown filesystem type, missing source
 * of a copy or a move between two filesystems. The errors of flystorage pass through untouched: catching
 * `FlystorageError` catches both.
 */
export class FileProviderError extends FlystorageError {
    readonly code = 'blackcube.fileprovider';
}

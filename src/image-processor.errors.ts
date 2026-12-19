/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * The error of an image processing: an unknown or missing driver, a refused output format, a rotation of an animated
 * image, or whatever `sharp` raises — its message is kept and the error itself is the `cause`.
 */
export class ImageProcessorError extends Error {
    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = 'ImageProcessorError';
    }
}

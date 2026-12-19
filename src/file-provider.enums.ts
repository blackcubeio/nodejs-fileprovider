/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * The aliases of the file provider (`FileProvider::ALIAS_FS`, `FileProvider::ALIAS_TMP`): the durable storage, the
 * default one, and the temporary one, where an upload lands.
 */
export enum FileProviderAlias {
    FS = '@blfs',
    TMP = '@bltmp',
}

/**
 * The types of filesystem — the `match` of the `FileProvider.php` constructor, without FTP and SFTP.
 */
export enum FilesystemType {
    LOCAL = 'local',
    S3 = 's3',
}

/**
 * The MIME type a write carries when its source cannot tell it.
 */
export enum MediaType {
    OCTET_STREAM = 'application/octet-stream',
    JPEG = 'image/jpeg',
    PNG = 'image/png',
    GIF = 'image/gif',
    WEBP = 'image/webp',
    AVIF = 'image/avif',
    SVG = 'image/svg+xml',
}

/**
 * The image drivers: `sharp` is the only one, where the PHP knows `gd`, `imagick` and `vips`.
 */
export enum ImageDriver {
    SHARP = 'sharp',
}

/**
 * The image operations a provider stacks, applied in their order of call.
 */
export enum ImageOperation {
    SCALE = 'scale',
    COVER = 'cover',
    PAD = 'pad',
    WATERMARK = 'watermark',
    CROP = 'crop',
    ROTATE = 'rotate',
    FLIP = 'flip',
    GRAYSCALE = 'grayscale',
    BLUR = 'blur',
}

/**
 * The output formats `format()` knows. `bmp`, `tiff` and `tif` are named by the PHP and refused here; any other
 * value encodes a JPEG.
 */
export enum ImageFormat {
    JPG = 'jpg',
    PNG = 'png',
    GIF = 'gif',
    WEBP = 'webp',
    AVIF = 'avif',
    BMP = 'bmp',
    TIFF = 'tiff',
    TIF = 'tif',
}

/**
 * The visibility of a file or a directory.
 */
export enum Visibility {
    PUBLIC = 'public',
    PRIVATE = 'private',
}

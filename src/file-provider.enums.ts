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
}

/**
 * The visibility of a file or a directory.
 */
export enum Visibility {
    PUBLIC = 'public',
    PRIVATE = 'private',
}

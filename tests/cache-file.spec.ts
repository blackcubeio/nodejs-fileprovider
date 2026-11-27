/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { CacheFile } from '../src/cache-file';
import type { FileProvider } from '../src/file-provider';
import { FileProviderError } from '../src/file-provider.errors';
import { FilesystemHelper } from './support/filesystem-helper';
import { fixture, formatOf, hasSharp, sizeOf, testImage } from './support/image-helper';

type Chain = (cacheFile: CacheFile, mark: Buffer) => CacheFile;

const sharpIt = (await hasSharp()) === true ? it : it.skip;

/**
 * What the PHP `CacheFile` gives for a chain of calls on the same files: the URL, and the size and format of the
 * image written in the cache. Measured with PHP 8.5 and the GD driver; a `null` size is a file that is not decoded.
 */
const MEASURED: Array<[string, string, Chain, string, number | null, number | null, string | null]> = [
    ['none', '@blfs/images/photo.jpg', (c) => c, '/cache/images/photo-1a9f69.jpg', 200, 150, 'jpeg'],
    ['scale(1600)', '@blfs/images/photo.jpg', (c) => c.scale(1600), '/cache/images/photo-8f75f0.jpg', 1600, 1200, 'jpeg'],
    ['scale(null, 100)', '@blfs/images/photo.jpg', (c) => c.scale(null, 100), '/cache/images/photo-2e7927.jpg', 133, 100, 'jpeg'],
    ['scale(100, 100)', '@blfs/images/photo.jpg', (c) => c.scale(100, 100), '/cache/images/photo-de7af6.jpg', 100, 75, 'jpeg'],
    ['cover(100, 75)', '@blfs/images/photo.jpg', (c) => c.cover(100, 75), '/cache/images/photo-b5c904.jpg', 100, 75, 'jpeg'],
    ['pad(100, 100)', '@blfs/images/photo.jpg', (c) => c.pad(100, 100), '/cache/images/photo-7cdd0c.jpg', 100, 100, 'jpeg'],
    ['pad(100, 100, ff0000)', '@blfs/images/photo.jpg', (c) => c.pad(100, 100, 'ff0000'), '/cache/images/photo-f735c9.jpg', 100, 100, 'jpeg'],
    ['crop(50, 50)', '@blfs/images/photo.jpg', (c) => c.crop(50, 50), '/cache/images/photo-e5ae78.jpg', 50, 50, 'jpeg'],
    ['crop(50, 50, 10, 20)', '@blfs/images/photo.jpg', (c) => c.crop(50, 50, 10, 20), '/cache/images/photo-f9c6ea.jpg', 50, 50, 'jpeg'],
    ['rotate(90)', '@blfs/images/photo.jpg', (c) => c.rotate(90), '/cache/images/photo-224f4c.jpg', 150, 200, 'jpeg'],
    ['rotate(45.5)', '@blfs/images/photo.jpg', (c) => c.rotate(45.5), '/cache/images/photo-b998f5.jpg', 248, 248, 'jpeg'],
    ['rotate(1/3)', '@blfs/images/photo.jpg', (c) => c.rotate(1 / 3), '/cache/images/photo-008e75.jpg', 201, 152, 'jpeg'],
    ['rotate(-90)', '@blfs/images/photo.jpg', (c) => c.rotate(-90), '/cache/images/photo-1a43b1.jpg', 150, 200, 'jpeg'],
    ['flip()', '@blfs/images/photo.jpg', (c) => c.flip(), '/cache/images/photo-7617fb.jpg', 200, 150, 'jpeg'],
    ['flip(vertical)', '@blfs/images/photo.jpg', (c) => c.flip('vertical'), '/cache/images/photo-07a857.jpg', 200, 150, 'jpeg'],
    ['grayscale()', '@blfs/images/photo.jpg', (c) => c.grayscale(), '/cache/images/photo-4d252f.jpg', 200, 150, 'jpeg'],
    ['blur()', '@blfs/images/photo.jpg', (c) => c.blur(), '/cache/images/photo-8b5f85.jpg', 200, 150, 'jpeg'],
    ['blur(10)', '@blfs/images/photo.jpg', (c) => c.blur(10), '/cache/images/photo-6671ad.jpg', 200, 150, 'jpeg'],
    ['watermark(content)', '@blfs/images/photo.jpg', (c, mark) => c.watermark(mark), '/cache/images/photo-4de04e.jpg', 200, 150, 'jpeg'],
    ['watermark(content, top-left, 0)', '@blfs/images/photo.jpg', (c, mark) => c.watermark(mark, 'top-left', 0), '/cache/images/photo-cabba4.jpg', 200, 150, 'jpeg'],
    ['quality(80)', '@blfs/images/photo.jpg', (c) => c.quality(80), '/cache/images/photo-5f10d5.jpg', 200, 150, 'jpeg'],
    ['format(webp)', '@blfs/images/photo.jpg', (c) => c.format('webp'), '/cache/images/photo-96bfa4.jpg', 200, 150, 'webp'],
    ['webp()', '@blfs/images/photo.jpg', (c) => c.webp(), '/cache/images/photo-96bfa4.jpg', 200, 150, 'webp'],
    ['png()', '@blfs/images/photo.jpg', (c) => c.png(), '/cache/images/photo-844b45.jpg', 200, 150, 'png'],
    ['jpg()', '@blfs/images/photo.jpg', (c) => c.jpg(), '/cache/images/photo-67f02d.jpg', 200, 150, 'jpeg'],
    ['scale(100).grayscale().quality(80).webp()', '@blfs/images/photo.jpg', (c) => c.scale(100).grayscale().quality(80).webp(), '/cache/images/photo-fd87a1.jpg', 100, 75, 'webp'],
    ['thumbnail(120)', '@blfs/images/photo.jpg', (c) => c.thumbnail(120), '/cache/images/photo-6cffcd.jpg', 120, 120, 'jpeg'],
    ['thumbnail(null, 90)', '@blfs/images/photo.jpg', (c) => c.thumbnail(null, 90), '/cache/images/photo-b428b7.jpg', 90, 90, 'jpeg'],
    ['thumbnail(100, 50)', '@blfs/images/photo.jpg', (c) => c.thumbnail(100, 50), '/cache/images/photo-049e3f.jpg', 100, 50, 'jpeg'],
    ['scale(50).thumbnail(100, 50)', '@blfs/images/photo.jpg', (c) => c.scale(50).thumbnail(100, 50), '/cache/images/photo-5b9f2b.jpg', 100, 50, 'jpeg'],
    ['root scale(100)', '@blfs/photo.jpg', (c) => c.scale(100), '/cache/photo-ff359a.jpg', 100, 75, 'jpeg'],
    ['no alias scale(100)', 'images/photo.jpg', (c) => c.scale(100), '/cache/images/photo-b992dc.jpg', 100, 75, 'jpeg'],
    ['no extension scale(100)', '@blfs/README', (c) => c.scale(100), '/cache/README-148b2d', 100, 75, 'jpeg'],
    ['pdf thumbnail(64)', '@blfs/docs/doc.pdf', (c) => c.thumbnail(64), '/cache/docs/doc-d39867.png', 128, 128, 'png'],
    ['pdf none', '@blfs/docs/doc.pdf', (c) => c, '/cache/docs/doc-6d9656.pdf', null, null, null],
    ['unknown thumbnail(64)', '@blfs/docs/data.xyz', (c) => c.thumbnail(64), '/cache/docs/data-8d4009.png', 128, 128, 'png'],
    ['no extension thumbnail(64)', '@blfs/README', (c) => c.thumbnail(64), '/cache/README-b236a0.png', 128, 128, 'png'],
    ['svg thumbnail(64)', '@blfs/icons/simple.svg', (c) => c.thumbnail(64), '/cache/icons/simple-c7ab65.svg', null, null, null],
    ['svg scale(64)', '@blfs/icons/simple.svg', (c) => c.scale(64), '/cache/icons/simple-eddd0d.svg', null, null, null],
];

/**
 * The chains whose size differs by one pixel between GD and sharp: the rotations by a free angle.
 */
const ONE_PIXEL_GAP = ['rotate(45.5)', 'rotate(1/3)'];

/**
 * The SHA-1 of the icons of the PHP package, measured there.
 */
const PHP_ICONS: Record<string, string> = {
    pdf: '5c0a3e9fea854f631890284ca0fbbbf75995c018',
    file: '166a0762dc07cdf4ae39df762aeaa0850bfd5807',
};

/**
 * The port of `tests/Provider/CacheFileCest.php`: one case per method of the Cest, same name. Where the Cest sets
 * the path by reflection, the port goes through `from()`.
 */
describe('CacheFileCest', () => {
    let helper: FilesystemHelper;
    let provider: FileProvider;
    let cacheDir: string;

    function createCacheFile(cachePath: string | undefined = cacheDir, cacheUrl: string | undefined = '/cache'): CacheFile {
        return new CacheFile({ fileProvider: provider, cachePath, cacheUrl });
    }

    async function cachedFile(url: string): Promise<Buffer> {
        return await readFile(join(cacheDir, url.slice('/cache/'.length)));
    }

    beforeEach(async () => {
        helper = new FilesystemHelper();
        provider = await helper.createLocalProvider('storage');
        cacheDir = await helper.localPath('cache');

        await provider.write('@blfs/simple.svg', await fixture('test-simple.svg'));
        await provider.write('@blfs/svgrepo.svg', await fixture('test-svgrepo.svg'));
        await provider.write('@blfs/image.jpg', await testImage());
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testSvgReturnsInlineContent', async () => {
        const result = await createCacheFile().from('@blfs/simple.svg').svg();

        expect(result).toContain('<svg');
        expect(result).toContain('<circle');
        expect(result).toContain('fill="red"');
    });

    it('testSvgWithClassOption', async () => {
        const result = await createCacheFile().from('@blfs/simple.svg').svg({ class: 'w-5 h-5 text-primary' });

        expect(result).toContain('class="w-5 h-5 text-primary"');
        expect(result).toContain('<circle');
    });

    it('testSvgWithMultipleOptions', async () => {
        const result = await createCacheFile().from('@blfs/simple.svg').svg({
            class: 'icon',
            id: 'my-icon',
            'data-tooltip': 'Hello',
        });

        expect(result).toContain('class="icon"');
        expect(result).toContain('id="my-icon"');
        expect(result).toContain('data-tooltip="Hello"');
    });

    it('testSvgWithoutOptionsReturnsOriginal', async () => {
        const result = await createCacheFile().from('@blfs/simple.svg').svg();

        expect(result).toContain('<circle cx="50" cy="50" r="40" fill="red"/>');
        expect(result).toContain('viewBox="0 0 100 100"');
    });

    it('testSvgFileReturnsUrl', async () => {
        const result = await createCacheFile().from('@blfs/simple.svg').svgFile();

        expect(result).toContain('/cache/simple.svg');
        expect(result).not.toContain('<svg');
    });

    it('testSvgInlineFalseReturnsUrl', async () => {
        const cacheFile = createCacheFile().from('@blfs/simple.svg');

        const result = await cacheFile.svg({}, false);

        expect(result).toBe(await cacheFile.svgFile());
    });

    it('testSvgRepoReturnsInlineContent', async () => {
        const result = await createCacheFile().from('@blfs/svgrepo.svg').svg();

        expect(result).toContain('<svg');
        expect(result).toContain('viewBox="0 0 36 36"');
        expect(result).toContain('fill="#F4900C"');
        expect(result).toContain('fill="#E1E8ED"');
    });

    it('testSvgRepoWithClassOverridesExisting', async () => {
        const result = await createCacheFile().from('@blfs/svgrepo.svg').svg({ class: 'w-5 h-5 text-primary-700' });

        expect(result).toContain('class="w-5 h-5 text-primary-700"');
        expect(result).not.toContain('iconify iconify--twemoji');
    });

    it('testSvgRepoWithOptionsPreservesExistingAttributes', async () => {
        const result = await createCacheFile().from('@blfs/svgrepo.svg').svg({ class: 'custom' });

        expect(result).toContain('aria-hidden="true"');
        expect(result).toContain('role="img"');
        expect(result).toContain('preserveAspectRatio="xMidYMid meet"');
        expect(result).toContain('<path');
    });

    it('testSvgRepoWithMultipleOptionsOverridesAndAdds', async () => {
        const result = await createCacheFile().from('@blfs/svgrepo.svg').svg({
            class: 'icon-small',
            width: '24px',
            height: '24px',
            'aria-label': 'Weather icon',
        });

        expect(result).toContain('class="icon-small"');
        expect(result).toContain('width="24px"');
        expect(result).toContain('height="24px"');
        expect(result).toContain('aria-label="Weather icon"');
        expect(result).not.toContain('800px');
    });

    it('testSvgRepoFileReturnsUrl', async () => {
        const result = await createCacheFile().from('@blfs/svgrepo.svg').svgFile();

        expect(result).toContain('/cache/svgrepo.svg');
        expect(result).not.toContain('<svg');
    });

    it('testSvgWithEmptyPathReturnsEmpty', async () => {
        expect(await createCacheFile().from('').svg()).toBe('');
    });

    it('testSvgWithNullPathReturnsEmpty', async () => {
        expect(await createCacheFile().svg()).toBe('');
    });

    it('testSvgWithNonExistentFileReturnsEmpty', async () => {
        expect(await createCacheFile().from('@blfs/does-not-exist.svg').svg()).toBe('');
    });

    it('testSvgWithoutCachePathThrows', async () => {
        const cacheFile = new CacheFile({ fileProvider: provider, cacheUrl: '/cache' }).from('@blfs/simple.svg');

        await expect(cacheFile.svg()).rejects.toBeInstanceOf(FileProviderError);
    });

    it('testSvgWithoutCacheUrlThrows', async () => {
        const cacheFile = new CacheFile({ fileProvider: provider, cachePath: cacheDir }).from('@blfs/simple.svg');

        await expect(cacheFile.svg()).rejects.toBeInstanceOf(FileProviderError);
    });

    it('testSvgCachesFileOnDisk', async () => {
        await createCacheFile().from('@blfs/simple.svg').svg();

        expect((await stat(join(cacheDir, 'simple.svg'))).isFile()).toBe(true);
    });

    it('testSvgUsesExistingCache', async () => {
        await createCacheFile().from('@blfs/simple.svg').svg();

        await writeFile(join(cacheDir, 'simple.svg'), '<svg><text>cached</text></svg>');

        const result = await createCacheFile().from('@blfs/simple.svg').svg();

        expect(result).toContain('<text>cached</text>');
    });

    sharpIt('testThumbnailWithWidthOnlyIsSquare', async () => {
        const cacheFile = createCacheFile().from('@blfs/image.jpg');

        const url = await cacheFile.thumbnail(120).getUrl();

        expect(url).not.toBe('');
        const size = await sizeOf(await readFile(join(cacheDir, basename(url))));
        expect(size.width).toBe(120);
        expect(size.height).toBe(120);
    });

    sharpIt('testThumbnailWithHeightOnlyIsSquare', async () => {
        const cacheFile = createCacheFile().from('@blfs/image.jpg');

        const url = await cacheFile.thumbnail(null, 90).getUrl();

        expect(url).not.toBe('');
        const size = await sizeOf(await readFile(join(cacheDir, basename(url))));
        expect(size.width).toBe(90);
        expect(size.height).toBe(90);
    });

    /**
     * What the specification of the port rules and the Cest does not measure.
     */
    describe('rules of the port', () => {
        beforeEach(async () => {
            const image = await testImage();

            await provider.write('@blfs/images/photo.jpg', image);
            await provider.write('@blfs/photo.jpg', image);
            await provider.write('@blfs/README', image);
            await provider.write('@blfs/docs/doc.pdf', '%PDF-1.4 test');
            await provider.write('@blfs/docs/data.xyz', 'unknown type');
            await provider.write('@blfs/icons/simple.svg', await fixture('test-simple.svg'));
        });

        sharpIt.each(MEASURED)('names the derived file as the PHP does: %s', async (label, path, chain, expectedUrl, width, height, format) => {
            const mark = await fixture('watermark.png');

            const url = await chain(createCacheFile().from(path), mark).getUrl();

            expect(url).toBe(expectedUrl);

            const contents = await cachedFile(url);

            if (width !== null && height !== null) {
                const size = await sizeOf(contents);
                const gap = ONE_PIXEL_GAP.includes(label) === true ? 1 : 0;

                expect(Math.abs(size.width - width)).toBeLessThanOrEqual(gap);
                expect(Math.abs(size.height - height)).toBeLessThanOrEqual(gap);
                expect(await formatOf(contents)).toBe(format);
            } else {
                expect(contents.equals(await provider.read(path))).toBe(true);
            }
        });

        it('serves the icons of the PHP package for what is neither an image nor an SVG', async () => {
            const pdf = await cachedFile(await createCacheFile().from('@blfs/docs/doc.pdf').thumbnail(64).getUrl());
            const unknown = await cachedFile(await createCacheFile().from('@blfs/docs/data.xyz').thumbnail(64).getUrl());

            expect(createHash('sha1').update(pdf).digest('hex')).toBe(PHP_ICONS.pdf);
            expect(createHash('sha1').update(unknown).digest('hex')).toBe(PHP_ICONS.file);
        });

        it('returns an empty URL without a path, with an empty path, for a missing file', async () => {
            expect(await createCacheFile().getUrl()).toBe('');
            expect(await createCacheFile().from('').getUrl()).toBe('');
            expect(await createCacheFile().from('@blfs/does-not-exist.jpg').scale(100).getUrl()).toBe('');
        });

        it('raises without cachePath or cacheUrl', async () => {
            const withoutPath = createCacheFile(undefined, '/cache').from('@blfs/image.jpg');
            const withoutUrl = new CacheFile({ fileProvider: provider, cachePath: cacheDir }).from('@blfs/image.jpg');

            await expect(new CacheFile({ fileProvider: provider, cacheUrl: '/cache' }).from('@blfs/image.jpg').getUrl())
                .rejects.toBeInstanceOf(FileProviderError);
            await expect(withoutUrl.getUrl()).rejects.toBeInstanceOf(FileProviderError);
            expect(await withoutPath.getUrl()).not.toBe('');
        });

        it('does not process again a file that is in the cache', async () => {
            const cacheFile = createCacheFile().from('@blfs/image.jpg').scale(100);
            const url = await cacheFile.getUrl();
            const cachedPath = join(cacheDir, basename(url));

            await writeFile(cachedPath, 'cached');

            expect(await createCacheFile().from('@blfs/image.jpg').scale(100).getUrl()).toBe(url);
            expect((await readFile(cachedPath)).toString()).toBe('cached');
        });

        it('creates the cache folders with the 0775 mode, the umask applied', async () => {
            await createCacheFile().from('@blfs/images/photo.jpg').scale(100).getUrl();

            const mode = (await stat(join(cacheDir, 'images'))).mode & 0o777;

            expect(mode).toBe(0o775 & ~process.umask());
        });

        it('trims the trailing slashes of cachePath and cacheUrl', async () => {
            const cacheFile = createCacheFile(`${cacheDir}/`, '/cache/').from('@blfs/images/photo.jpg');

            expect(await cacheFile.scale(1600).getUrl()).toBe('/cache/images/photo-8f75f0.jpg');
        });

        it('returns clones: the configured instance and the chain in progress do not change', async () => {
            const configured = createCacheFile();
            const photo = configured.from('@blfs/images/photo.jpg');
            const scaled = photo.scale(1600);

            expect(photo).not.toBe(configured);
            expect(scaled).not.toBe(photo);
            expect(await configured.getUrl()).toBe('');
            expect(await photo.getUrl()).toBe('/cache/images/photo-1a9f69.jpg');
            expect(await scaled.getUrl()).toBe('/cache/images/photo-8f75f0.jpg');
            expect(await scaled.from('@blfs/images/photo.jpg').getUrl()).toBe('/cache/images/photo-1a9f69.jpg');
        });
    });
});

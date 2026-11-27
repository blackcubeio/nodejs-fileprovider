/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { CacheFile } from '../src/cache-file';
import type { FileProvider } from '../src/file-provider';
import { FileProviderError } from '../src/file-provider.errors';
import { FilesystemHelper } from './support/filesystem-helper';
import { fixture, testImage } from './support/image-helper';

/**
 * The port of `tests/DocExamples/CacheFileDocCest.php`: one case per method of the Cest, same name — the examples of
 * the documentation, replayed. Where the Cest sets the path by reflection, the port goes through `from()`; where it
 * casts to a string, the port awaits `getUrl()`.
 */
describe('CacheFileDocCest', () => {
    let helper: FilesystemHelper;
    let provider: FileProvider;
    let cacheDir: string;

    function createCacheFile(cachePath: string | undefined = cacheDir, cacheUrl: string | undefined = '/cache'): CacheFile {
        return new CacheFile({ fileProvider: provider, cachePath, cacheUrl });
    }

    beforeEach(async () => {
        helper = new FilesystemHelper();
        provider = await helper.createLocalProvider('storage');
        cacheDir = await helper.localPath('cache');

        await provider.write('@blfs/images/photo.jpg', await testImage());
        await provider.write('@blfs/icons/check.svg', await fixture('test-simple.svg'));
        await provider.write('@blfs/icons/weather.svg', await fixture('test-svgrepo.svg'));
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testConstructor', () => {
        const cacheFile = new CacheFile({
            fileProvider: provider,
            cachePath: cacheDir,
            cacheUrl: '/cache',
        });

        expect(cacheFile).toBeInstanceOf(CacheFile);
    });

    it('testToStringReturnsUrl', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').getUrl();

        expect(url).toContain('/cache/');
        expect(url).toContain('photo');
        expect(url).toContain('.jpg');
    });

    it('testToStringEmptyOnMissingFile', async () => {
        expect(await createCacheFile().from('@blfs/missing.jpg').getUrl()).toBe('');
    });

    it('testScale', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').scale(100).getUrl();

        expect(url).toContain('/cache/');
        expect(url).not.toBe('');
    });

    it('testCover', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').cover(100, 75).getUrl();

        expect(url).not.toBe('');
    });

    it('testPad', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').pad(100, 100, '#ffffff').getUrl();

        expect(url).not.toBe('');
    });

    it('testCrop', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').crop(50, 50).getUrl();

        expect(url).not.toBe('');
    });

    it('testRotate', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').rotate(90).getUrl();

        expect(url).not.toBe('');
    });

    it('testFlip', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').flip('horizontal').getUrl();

        expect(url).not.toBe('');
    });

    it('testGreyscale', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').grayscale().getUrl();

        expect(url).not.toBe('');
    });

    it('testBlur', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').blur(10).getUrl();

        expect(url).not.toBe('');
    });

    it('testQuality', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').quality(75).getUrl();

        expect(url).not.toBe('');
    });

    it('testFormat', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').format('webp').getUrl();

        expect(url).not.toBe('');
    });

    it('testWebpShortcut', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').webp().getUrl();

        expect(url).not.toBe('');
    });

    it('testPngShortcut', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').png().getUrl();

        expect(url).not.toBe('');
    });

    it('testJpgShortcut', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').jpg().getUrl();

        expect(url).not.toBe('');
    });

    it('testChaining', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg')
            .cover(100, 75)
            .grayscale()
            .quality(85)
            .webp()
            .getUrl();

        expect(url).not.toBe('');
    });

    it('testThumbnailImage', async () => {
        const url = await createCacheFile().from('@blfs/images/photo.jpg').thumbnail(100, 100).getUrl();

        expect(url).not.toBe('');
    });

    it('testThumbnailSvg', async () => {
        const url = await createCacheFile().from('@blfs/icons/check.svg').thumbnail(100, 100).getUrl();

        expect(url).not.toBe('');
    });

    it('testSvgInline', async () => {
        const svgContent = await createCacheFile().from('@blfs/icons/check.svg').svg();

        expect(svgContent).toContain('<svg');
        expect(svgContent).toContain('<circle');
    });

    it('testSvgWithClass', async () => {
        const svgContent = await createCacheFile().from('@blfs/icons/check.svg').svg({
            class: 'w-5 h-5 text-primary-700',
        });

        expect(svgContent).toContain('class="w-5 h-5 text-primary-700"');
    });

    it('testSvgWithMultipleAttributes', async () => {
        const svgContent = await createCacheFile().from('@blfs/icons/check.svg').svg({
            class: 'icon',
            'aria-hidden': 'true',
            width: '24px',
            height: '24px',
        });

        expect(svgContent).toContain('class="icon"');
        expect(svgContent).toContain('aria-hidden="true"');
        expect(svgContent).toContain('width="24px"');
        expect(svgContent).toContain('height="24px"');
    });

    it('testSvgInlineFalse', async () => {
        const url = await createCacheFile().from('@blfs/icons/check.svg').svg({}, false);

        expect(url).toContain('/cache/');
        expect(url).not.toContain('<svg');
    });

    it('testSvgFile', async () => {
        const url = await createCacheFile().from('@blfs/icons/check.svg').svgFile();

        expect(url).toContain('/cache/');
        expect(url).not.toContain('<svg');
    });

    it('testSvgWithRealWorldSvg', async () => {
        const svgContent = await createCacheFile().from('@blfs/icons/weather.svg').svg({
            class: 'w-5 h-5 text-primary-700 dark:text-primary-400',
        });

        expect(svgContent).toContain('class="w-5 h-5 text-primary-700 dark:text-primary-400"');
        expect(svgContent).not.toContain('iconify iconify--twemoji');
        expect(svgContent).toContain('aria-hidden="true"');
        expect(svgContent).toContain('role="img"');
    });

    it('testFluentImmutability', () => {
        const cacheFile = createCacheFile().from('@blfs/images/photo.jpg');

        const scaled = cacheFile.scale(100);
        const covered = cacheFile.cover(100, 75);

        expect(scaled).not.toBe(cacheFile);
        expect(covered).not.toBe(cacheFile);
        expect(covered).not.toBe(scaled);
    });

    it('testThrowsWithoutCachePath', async () => {
        const cacheFile = new CacheFile({ fileProvider: provider, cacheUrl: '/cache' }).from('@blfs/images/photo.jpg');

        await expect(cacheFile.getUrl()).rejects.toBeInstanceOf(FileProviderError);
    });

    it('testThrowsWithoutCacheUrl', async () => {
        const cacheFile = new CacheFile({ fileProvider: provider, cachePath: cacheDir }).from('@blfs/images/photo.jpg');

        await expect(cacheFile.getUrl()).rejects.toBeInstanceOf(FileProviderError);
    });
});

/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FileProvider } from '../src/file-provider';
import { ImageProcessorError } from '../src/image-processor.errors';
import { contentsOf, FilesystemHelper, streamOf } from './support/filesystem-helper';
import { animatedGif, colorAt, hasSharp, plainPng, sizeOf, testImage } from './support/image-helper';

const sharpDescribe = (await hasSharp()) === true ? describe : describe.skip;

/**
 * The port of `tests/Provider/ImageProcessorCest.php`: one case per method of the Cest, same name. The images are
 * read back with `sharp` where the Cest reads them back with GD: the whole Cest needs `sharp` and is skipped
 * without it.
 */
sharpDescribe('ImageProcessorCest', () => {
    let helper: FilesystemHelper;
    let provider: FileProvider;

    beforeEach(async () => {
        helper = new FilesystemHelper();
        provider = await helper.createLocalProvider('storage');
        await provider.write('@blfs/image.jpg', await testImage());
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testCoverOnRead', async () => {
        const contents = await provider.cover(100, 75).read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(100);
        expect(size.height).toBe(75);
    });

    it('testScaleWidthOnly', async () => {
        const contents = await provider.scale(100).read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(100);
        expect(size.height).toBe(75);
    });

    it('testRotateOnRead', async () => {
        const contents = await provider.rotate(90).read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(150);
        expect(size.height).toBe(200);
    });

    it('testGreyscaleOnRead', async () => {
        const contents = await provider.grayscale().read('@blfs/image.jpg');
        const color = await colorAt(contents, 10, 10);

        expect(color.green).toBe(color.red);
        expect(color.blue).toBe(color.green);
    });

    it('testFluentChaining', async () => {
        const contents = await provider
            .scale(100)
            .grayscale()
            .quality(80)
            .read('@blfs/image.jpg');
        const size = await sizeOf(contents);
        const color = await colorAt(contents, 10, 10);

        expect(size.width).toBe(100);
        expect(color.green).toBe(color.red);
    });

    it('testImmutableFluent', async () => {
        const original = provider;
        const covered = original.cover(100, 75);
        const grayscale = covered.grayscale();

        expect(covered).not.toBe(original);
        expect(grayscale).not.toBe(covered);

        const size = await sizeOf(await original.read('@blfs/image.jpg'));

        expect(size.width).toBe(200);
        expect(size.height).toBe(150);
    });

    it('testProcessorsOnWrite', async () => {
        const originalContents = await testImage();

        await provider.cover(100, 75).write('@blfs/resized.jpg', originalContents);

        const size = await sizeOf(await provider.read('@blfs/resized.jpg'));

        expect(size.width).toBe(100);
        expect(size.height).toBe(75);
    });

    it('testNoProcessingWithoutIntervention', async () => {
        const textContent = 'This is plain text';
        await provider.write('@blfs/text.txt', textContent);

        const contents = await provider.cover(100, 100).read('@blfs/text.txt');

        expect(contents.toString()).toBe(textContent);
    });

    it('testCropOnRead', async () => {
        const contents = await provider.crop(50, 50).read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(50);
        expect(size.height).toBe(50);
    });

    it('testBlurOnRead', async () => {
        const contents = await provider.blur(10).read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(200);
        expect(size.height).toBe(150);
    });

    it('testFlipHorizontal', async () => {
        const contents = await provider.flip('horizontal').read('@blfs/image.jpg');
        const size = await sizeOf(contents);

        expect(size.width).toBe(200);
        expect(size.height).toBe(150);

        const leftColor = await colorAt(contents, 10, 75);

        expect(leftColor.red).toBeLessThan(10);
        expect(leftColor.green).toBeLessThan(10);
        expect(leftColor.blue).toBeGreaterThan(245);
    });

    it('testWatermarkOnRead', async () => {
        const watermarkPath = join(tmpdir(), `fileprovider-watermark-${process.pid}.png`);
        await writeFile(watermarkPath, await plainPng(20, 20, '#0000ff'));
        let contents: Buffer;

        try {
            contents = await provider.watermark(watermarkPath, 'top-left', 0).read('@blfs/image.jpg');
        } finally {
            await rm(watermarkPath, { force: true });
        }

        const size = await sizeOf(contents);

        expect(size.width).toBe(200);
        expect(size.height).toBe(150);

        const markColor = await colorAt(contents, 5, 5);

        expect(markColor.red).toBeLessThan(10);
        expect(markColor.blue).toBeGreaterThan(245);

        const sourceColor = await colorAt(contents, 10, 75);

        expect(sourceColor.red).toBeGreaterThan(245);
    });

    it('testQualityOnRead', async () => {
        const highQuality = await provider.quality(100).read('@blfs/image.jpg');
        const lowQuality = await provider.quality(10).read('@blfs/image.jpg');

        expect(lowQuality.length).toBeLessThan(highQuality.length);
    });

    it('testFormatAloneConverts', async () => {
        const contents = await provider.format('png').read('@blfs/image.jpg');

        expect(contents.subarray(0, 4).toString('latin1')).toBe('\x89PNG');
    });

    /**
     * What the specification of the port rules and the Cest does not measure.
     */
    describe('rules of the port', () => {
        it('applies the stack to a stream on read and on write', async () => {
            const read = await contentsOf(await provider.scale(100).readStream('@blfs/image.jpg'));

            expect((await sizeOf(read)).width).toBe(100);

            await provider.scale(50).writeStream('@blfs/streamed.jpg', streamOf(await testImage()));

            expect((await sizeOf(await provider.read('@blfs/streamed.jpg'))).width).toBe(50);
        });

        it('keeps the first quality and the first format', async () => {
            const contents = await provider.format('png').format('webp').read('@blfs/image.jpg');

            expect(contents.subarray(0, 4).toString('latin1')).toBe('\x89PNG');

            const first = await provider.quality(10).quality(100).read('@blfs/image.jpg');
            const low = await provider.quality(10).read('@blfs/image.jpg');

            expect(first.length).toBe(low.length);
        });

        it('encodes a JPEG for an unknown format', async () => {
            const contents = await provider.format('unknown').read('@blfs/image.jpg');

            expect(contents.subarray(0, 2).toString('hex')).toBe('ffd8');
        });

        it('refuses the bmp and tiff output formats', async () => {
            await expect(provider.format('bmp').read('@blfs/image.jpg')).rejects.toBeInstanceOf(ImageProcessorError);
            await expect(provider.format('tiff').read('@blfs/image.jpg')).rejects.toBeInstanceOf(ImageProcessorError);
            await expect(provider.format('tif').read('@blfs/image.jpg')).rejects.toBeInstanceOf(ImageProcessorError);
        });

        it('returns a BMP source untouched', async () => {
            const bmp = Buffer.concat([Buffer.from('BM'), Buffer.alloc(64)]);
            await provider.write('@blfs/image.bmp', bmp);

            const contents = await provider.cover(10, 10).format('png').read('@blfs/image.bmp');

            expect(contents.equals(bmp)).toBe(true);
        });

        it('flattens the transparency on white for a JPEG', async () => {
            await provider.write('@blfs/transparent.png', await plainPng(20, 20, { r: 0, g: 0, b: 0, alpha: 0 }));

            const contents = await provider.format('jpg').read('@blfs/transparent.png');
            const color = await colorAt(contents, 10, 10);

            expect(color.red).toBeGreaterThan(245);
            expect(color.green).toBeGreaterThan(245);
            expect(color.blue).toBeGreaterThan(245);
        });

        it('crops inside the image, and draws like GD outside of it', async () => {
            const inside = await provider.crop(50, 50, 150, 100).format('png').read('@blfs/image.jpg');
            const insideColor = await colorAt(inside, 25, 25);

            expect((await sizeOf(inside)).width).toBe(50);
            expect(insideColor.blue).toBeGreaterThan(245);

            const past = await provider.crop(50, 50, 180, 130).format('png').read('@blfs/image.jpg');
            const pastSize = await sizeOf(past);
            const sourceColor = await colorAt(past, 10, 10);
            const blackColor = await colorAt(past, 40, 40);

            expect(pastSize.width).toBe(50);
            expect(pastSize.height).toBe(50);
            expect(sourceColor.blue).toBeGreaterThan(245);
            expect(blackColor.red + blackColor.green + blackColor.blue).toBe(0);

            const before = await provider.crop(50, 50, -10, -10).format('png').read('@blfs/image.jpg');
            const whiteColor = await colorAt(before, 2, 2);
            const redColor = await colorAt(before, 30, 30);

            expect(whiteColor.red + whiteColor.green + whiteColor.blue).toBe(765);
            expect(redColor.red).toBeGreaterThan(245);
            expect(redColor.blue).toBeLessThan(10);
        });

        it('cuts a watermark that leaves the image', async () => {
            const mark = await plainPng(300, 300, '#00ff00');

            const contents = await provider.watermark(mark, 'center', 0).format('png').read('@blfs/image.jpg');
            const size = await sizeOf(contents);
            const color = await colorAt(contents, 100, 75);

            expect(size.width).toBe(200);
            expect(size.height).toBe(150);
            expect(color.green).toBeGreaterThan(245);
        });

        it('keeps every frame of an animated GIF, and refuses to rotate it', async () => {
            await provider.write('@blfs/animated.gif', await animatedGif(40, 30, [[255, 0, 0], [0, 255, 0], [0, 0, 255]]));

            const scaled = await provider.scale(20).read('@blfs/animated.gif');
            const scaledSize = await sizeOf(scaled);

            expect(scaledSize.width).toBe(20);
            expect(scaledSize.height).toBe(15);
            expect(scaledSize.pages).toBe(3);

            const still = await provider.scale(20).format('png').read('@blfs/animated.gif');

            expect((await sizeOf(still)).pages).toBe(1);

            await expect(provider.rotate(90).read('@blfs/animated.gif')).rejects.toBeInstanceOf(ImageProcessorError);
        });

        it('raises the error of sharp as the cause', async () => {
            let raised: unknown = null;

            try {
                await provider.quality(150).read('@blfs/image.jpg');
            } catch (error: unknown) {
                raised = error;
            }

            expect(raised).toBeInstanceOf(ImageProcessorError);
            expect((raised as ImageProcessorError).cause).toBeInstanceOf(Error);
            expect((raised as ImageProcessorError).message).toBe(((raised as ImageProcessorError).cause as Error).message);
        });
    });
});

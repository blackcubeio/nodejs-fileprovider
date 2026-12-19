/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ImageProcessor } from '../../src/image-processor';

type SharpFactory = typeof import('sharp').default;

export interface IPixel {
    red: number;
    green: number;
    blue: number;
}

export interface IImageSize {
    width: number;
    height: number;
    pages: number;
}

const fixturesPath = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

/**
 * Whether `sharp` is installed, as the package itself tells it. `sharp` is an optional peer dependency: the cases
 * that process an image or read one back are skipped without it.
 */
export async function hasSharp(): Promise<boolean> {
    return await new ImageProcessor().isAvailable();
}

/**
 * The `sharp` module, imported when an image is read back or made: the helper loads without it.
 */
async function sharpFactory(): Promise<SharpFactory> {
    const module = await import('sharp');

    return module.default;
}

/**
 * A file of `tests/support/fixtures`.
 */
export async function fixture(name: string): Promise<Buffer> {
    return await readFile(join(fixturesPath, name));
}

/**
 * The image of the PHP tests: 200 × 150, red on the left, blue on the right.
 */
export async function testImage(): Promise<Buffer> {
    return await fixture('test-image.jpg');
}

/**
 * The size of an encoded image and its number of frames, read back by decoding it.
 */
export async function sizeOf(contents: Buffer): Promise<IImageSize> {
    const sharp = await sharpFactory();
    const metadata = await sharp(contents, { animated: true }).metadata();
    const pages = metadata.pages ?? 1;

    return {
        width: metadata.width,
        height: (metadata.pageHeight ?? metadata.height),
        pages,
    };
}

/**
 * The format of an encoded image (`jpeg`, `png`, `webp`…), read back by decoding it.
 */
export async function formatOf(contents: Buffer): Promise<string> {
    const sharp = await sharpFactory();
    const metadata = await sharp(contents).metadata();

    return metadata.format;
}

/**
 * The colour of a pixel of an encoded image, read back by decoding it.
 */
export async function colorAt(contents: Buffer, x: number, y: number): Promise<IPixel> {
    const sharp = await sharpFactory();
    const { data, info } = await sharp(contents).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const offset = (y * info.width + x) * info.channels;

    return {
        red: data[offset],
        green: data[offset + 1],
        blue: data[offset + 2],
    };
}

/**
 * A plain image of one colour, encoded as PNG.
 */
export async function plainPng(width: number, height: number, background: string | { r: number; g: number; b: number; alpha: number }): Promise<Buffer> {
    const sharp = await sharpFactory();

    return await sharp({
        create: {
            width,
            height,
            channels: 4,
            background,
        },
    }).png().toBuffer();
}

/**
 * An animated GIF of plain frames, one per colour.
 */
export async function animatedGif(width: number, height: number, colors: Array<[number, number, number]>): Promise<Buffer> {
    const sharp = await sharpFactory();
    const frames = colors.map(([red, green, blue]) => {
        const frame = Buffer.alloc(width * height * 3);
        for (let offset = 0; offset < frame.length; offset += 3) {
            frame[offset] = red;
            frame[offset + 1] = green;
            frame[offset + 2] = blue;
        }

        return frame;
    });

    return await sharp(Buffer.concat(frames), {
        raw: {
            width,
            height: height * colors.length,
            channels: 3,
            pageHeight: height,
        },
    }).gif({ delay: colors.map(() => 100), loop: 0 }).toBuffer();
}

/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { SvgSerializer } from '../src/svg-serializer';
import { fixture } from './support/image-helper';

interface IMeasuredSvg {
    name: string;
    source: string;
    options: Record<string, string>;
    output: string;
    changed: boolean;
}

/**
 * The SVG the parser repairs without a word where libxml refuses them: the PHP returns them untouched, this port
 * returns them repaired, with the attributes set.
 */
const REPAIRED = ['malformed self closing', 'malformed stray ampersand'];

/**
 * The SVG of `php-svg.json` — each one with the output of `CacheFile::svg($options)` measured with PHP 8.5 and
 * libxml: the output of the port is the same, byte for byte.
 */
describe('SvgSerializer', () => {
    let measured: IMeasuredSvg[];

    beforeAll(async () => {
        measured = JSON.parse((await fixture('php-svg.json')).toString()) as IMeasuredSvg[];
    });

    it('writes every measured SVG as the PHP does', () => {
        const serializer = new SvgSerializer();
        const gaps = measured
            .filter((entry) => REPAIRED.includes(entry.name) === false)
            .filter((entry) => serializer.withAttributes(entry.source, entry.options) !== entry.output)
            .map((entry) => entry.name);

        expect(measured.length).toBe(60);
        expect(gaps).toEqual([]);
    });

    it('returns untouched what libxml refuses', () => {
        const serializer = new SvgSerializer();
        const refused = measured.filter((entry) => entry.changed === false && REPAIRED.includes(entry.name) === false);
        const touched = refused
            .filter((entry) => serializer.withAttributes(entry.source, entry.options) !== entry.source)
            .map((entry) => entry.name);

        expect(refused.length).toBeGreaterThan(15);
        expect(touched).toEqual([]);
    });

    it('repairs what the parser takes and libxml refuses', () => {
        const serializer = new SvgSerializer();
        const repaired = measured
            .filter((entry) => REPAIRED.includes(entry.name) === true)
            .map((entry) => serializer.withAttributes(entry.source, entry.options));

        expect(repaired).toEqual([
            '<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-primary"><circle r="2"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-primary"><text>a &amp; b</text></svg>',
        ]);
    });
});

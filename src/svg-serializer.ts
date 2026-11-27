/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { DOMParser } from '@xmldom/xmldom';
import type {
    CharacterData as XmlCharacterData,
    Element as XmlElement,
    Node as XmlNode,
    ProcessingInstruction as XmlProcessingInstruction,
} from '@xmldom/xmldom';

const ELEMENT_NODE = 1;

const TEXT_NODE = 3;

const CDATA_SECTION_NODE = 4;

const PROCESSING_INSTRUCTION_NODE = 7;

const COMMENT_NODE = 8;

const ROOT_NAME = 'svg';

const NAMESPACE_ATTRIBUTE = 'xmlns';

const NAMESPACE_PREFIX = 'xmlns:';

/**
 * The prefixes XML binds itself: never given to the parser as undeclared.
 */
const RESERVED_PREFIXES = ['xml', 'xmlns'];

/**
 * The namespace an undeclared prefix is bound to for the parser, which refuses an unbound prefix where libxml takes
 * it. It never reaches the output.
 */
const UNDECLARED_NAMESPACE = 'urn:blackcube:undeclared';

const BYTE_ORDER_MARK = '﻿';

/**
 * A reference to an entity of the DOCTYPE travels through the parser between these two private use characters, and
 * comes out as `&name;`, as libxml leaves it.
 */
const REFERENCE_START = '';

const REFERENCE_END = '';

const PREDEFINED_ENTITIES = ['amp', 'lt', 'gt', 'quot', 'apos'];

interface ISvgAttribute {
    name: string;
    value: string;
}

/**
 * The attributes of the root of an SVG, set and written back as the PHP does it with libxml
 * (`DOMElement::setAttribute`, `DOMDocument::saveXML($element)`): the inline SVG of a page is the same whether the
 * PHP or this port renders it.
 *
 * What libxml writes, reproduced here: the root element alone, the namespace declarations first, the attributes in
 * the order of the source, an empty element as `<x/>`, the entities of the DOCTYPE left as `&name;`, the characters
 * out of ASCII of an attribute as `&#x…;` unless the source declares an encoding.
 */
export class SvgSerializer {
    /**
     * Set attributes on the root of an SVG. An SVG that is not well formed, or whose root is not `svg`, is returned
     * untouched.
     */
    withAttributes(svg: string, attributes: Record<string, string>): string {
        let result = svg;
        const root = this.parse(svg);

        if (root !== null && root.tagName === ROOT_NAME) {
            const hasEncoding = /^﻿?<\?xml\s[^>]*?\bencoding\s*=/.test(svg);
            const rootAttributes = this.mergedAttributes(this.elementAttributes(root), attributes);

            result = this.serializeElement(root, rootAttributes, hasEncoding);
        }

        return result;
    }

    /**
     * The root element of an SVG, `null` when the SVG is not well formed. Whatever the parser reports, a warning
     * included, is a refusal: libxml stops on what this parser repairs.
     */
    protected parse(svg: string): XmlElement | null {
        let root: XmlElement | null = null;
        let isWellFormed = svg.includes(REFERENCE_START) === false && svg.includes(REFERENCE_END) === false;

        if (isWellFormed === true) {
            const source = svg.startsWith(BYTE_ORDER_MARK) === true ? svg.slice(1) : svg;

            try {
                const parser = new DOMParser({
                    onError: () => {
                        isWellFormed = false;
                    },
                    xmlns: this.undeclaredPrefixes(source),
                });
                const parsed = parser.parseFromString(this.protectedReferences(source), 'text/xml');

                if (isWellFormed === true) {
                    root = parsed.documentElement;
                }
            } catch {
                root = null;
            }
        }

        return root;
    }

    /**
     * Every prefix the source uses, bound for the parser: the declarations of the source take over the ones that are
     * declared.
     */
    protected undeclaredPrefixes(source: string): Record<string, string> {
        const prefixes: Record<string, string> = {};

        for (const match of source.matchAll(/[<\s/]([A-Za-z_][\w.-]*):[A-Za-z_]/g)) {
            if (RESERVED_PREFIXES.includes(match[1]) === false) {
                prefixes[match[1]] = UNDECLARED_NAMESPACE;
            }
        }

        return prefixes;
    }

    /**
     * The source with the references to the entities its DOCTYPE declares put out of reach of the parser, which
     * knows the predefined entities only.
     */
    protected protectedReferences(source: string): string {
        let protectedSource = source;
        const doctype = /<!DOCTYPE[^[>]*\[([\s\S]*?)\]\s*>/.exec(source);

        if (doctype !== null) {
            const names = [...doctype[1].matchAll(/<!ENTITY\s+([^\s%"']+)\s/g)]
                .map((match) => match[1])
                .filter((name) => PREDEFINED_ENTITIES.includes(name) === false);
            const bodyStart = doctype.index + doctype[0].length;
            const body = source.slice(bodyStart).replace(/&([^\s;&#]+);/g, (reference: string, name: string) => {
                return names.includes(name) === true ? `${REFERENCE_START}${name}${REFERENCE_END}` : reference;
            });

            protectedSource = `${source.slice(0, bodyStart)}${body}`;
        }

        return protectedSource;
    }

    /**
     * The attributes of an element in the order libxml writes them: the namespace declarations, then the others,
     * each group in the order of the source.
     */
    protected elementAttributes(element: XmlElement): ISvgAttribute[] {
        const declarations: ISvgAttribute[] = [];
        const others: ISvgAttribute[] = [];

        for (let index = 0; index < element.attributes.length; index++) {
            const attribute = element.attributes.item(index);
            if (attribute !== null && this.isNamespaceDeclaration(attribute.name) === true) {
                declarations.push({ name: attribute.name, value: attribute.value });
            } else if (attribute !== null) {
                others.push({ name: attribute.name, value: attribute.value });
            }
        }

        return [...declarations, ...others];
    }

    /**
     * The attributes of the root once the asked ones are set, as `DOMElement::setAttribute` sets them: an existing
     * attribute is replaced where it stands, a new one goes last. A namespace that is already declared is left as it
     * is; `xmlns` on a root that declares none goes first.
     */
    protected mergedAttributes(existing: ISvgAttribute[], attributes: Record<string, string>): ISvgAttribute[] {
        const merged = existing.map((attribute) => ({ ...attribute }));

        for (const [name, value] of Object.entries(attributes)) {
            const current = merged.find((attribute) => attribute.name === name);

            if (current !== undefined && this.isNamespaceDeclaration(name) === false) {
                current.value = String(value);
            } else if (current === undefined && name === NAMESPACE_ATTRIBUTE) {
                const position = merged.filter((attribute) => this.isNamespaceDeclaration(attribute.name) === true).length;
                merged.splice(position, 0, { name, value: String(value) });
            } else if (current === undefined) {
                merged.push({ name, value: String(value) });
            }
        }

        return merged;
    }

    protected isNamespaceDeclaration(name: string): boolean {
        return name === NAMESPACE_ATTRIBUTE || name.startsWith(NAMESPACE_PREFIX) === true;
    }

    protected serializeElement(element: XmlElement, attributes: ISvgAttribute[], hasEncoding: boolean): string {
        const writtenAttributes = attributes
            .map((attribute) => ` ${attribute.name}="${this.escapeAttribute(attribute.value, hasEncoding)}"`)
            .join('');
        let children = '';

        for (let index = 0; index < element.childNodes.length; index++) {
            children += this.serializeNode(element.childNodes.item(index) as XmlNode, hasEncoding);
        }

        return children === ''
            ? `<${element.tagName}${writtenAttributes}/>`
            : `<${element.tagName}${writtenAttributes}>${children}</${element.tagName}>`;
    }

    protected serializeNode(node: XmlNode, hasEncoding: boolean): string {
        let written = '';

        if (node.nodeType === ELEMENT_NODE) {
            const element = node as XmlElement;
            written = this.serializeElement(element, this.elementAttributes(element), hasEncoding);
        } else if (node.nodeType === TEXT_NODE) {
            written = this.escapeText((node as XmlCharacterData).data);
        } else if (node.nodeType === CDATA_SECTION_NODE) {
            const data = (node as XmlCharacterData).data;
            written = data === '' ? '' : `<![CDATA[${this.restoredReferences(data)}]]>`;
        } else if (node.nodeType === COMMENT_NODE) {
            written = `<!--${this.restoredReferences((node as XmlCharacterData).data)}-->`;
        } else if (node.nodeType === PROCESSING_INSTRUCTION_NODE) {
            const instruction = node as XmlProcessingInstruction;
            const data = instruction.data === '' ? '' : ` ${this.restoredReferences(instruction.data)}`;
            written = `<?${instruction.target}${data}?>`;
        }

        return written;
    }

    /**
     * A text as libxml writes it: `&`, `<`, `>` and the carriage return escaped, the rest as it is.
     */
    protected escapeText(text: string): string {
        const escaped = text.replace(/[&<>\r]/g, (character: string) => {
            let entity = '&#13;';

            if (character === '&') {
                entity = '&amp;';
            } else if (character === '<') {
                entity = '&lt;';
            } else if (character === '>') {
                entity = '&gt;';
            }

            return entity;
        });

        return this.restoredReferences(escaped);
    }

    /**
     * An attribute value as libxml writes it: the markup characters, the double quote, the tabulation and the line
     * breaks escaped; the characters out of ASCII as `&#x…;` when the source declares no encoding.
     */
    protected escapeAttribute(value: string, hasEncoding: boolean): string {
        const escaped = value.replace(/[&<>"\n\r\t]|[^\u0000-\u007F]/gu, (character: string) => {
            let entity = character;

            if (character === '&') {
                entity = '&amp;';
            } else if (character === '<') {
                entity = '&lt;';
            } else if (character === '>') {
                entity = '&gt;';
            } else if (character === '"') {
                entity = '&quot;';
            } else if (character === '\n') {
                entity = '&#10;';
            } else if (character === '\r') {
                entity = '&#13;';
            } else if (character === '\t') {
                entity = '&#9;';
            } else if (hasEncoding === false) {
                entity = `&#x${(character.codePointAt(0) as number).toString(16).toUpperCase()};`;
            }

            return entity;
        });

        return this.restoredReferences(escaped);
    }

    /**
     * The references to the entities of the DOCTYPE, back to `&name;`.
     */
    protected restoredReferences(text: string): string {
        return text.replace(/([^]*)/g, '&$1;');
    }
}

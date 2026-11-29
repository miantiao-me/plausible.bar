declare module "undom" {
  export interface UndomAttribute {
    name: string;
    value: string;
  }

  export interface UndomNode {
    nodeType: number;
    nodeName: string;
    nodeValue: string | null;
    data?: string | null;
    parentNode: UndomNode | null;
    childNodes: UndomNode[];
    attributes: UndomAttribute[];
    __e?: Record<string, unknown>;
    getAttributeNS(ns: string | null, name: string): string | null;
    appendChild(child: UndomNode): UndomNode;
    contains?(node: UndomNode | null): boolean;
    [key: string]: unknown;
  }

  export interface UndomDocument {
    body: UndomNode;
    createElement(tag: string): UndomNode;
    createTextNode(text: string): UndomNode;
  }

  export default function undom(): UndomDocument;
}

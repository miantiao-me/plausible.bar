import { h, options, render, type ComponentChildren, type FunctionComponent } from "preact";
import undom, { type UndomNode } from "undom";

export interface TreeNode {
  type: string;
  props: Record<string, unknown>;
  children: Array<TreeNode | string>;
  key?: string;
}

const doc = undom();
(globalThis as { document?: unknown }).document = doc;

// Polyfills Preact needs that undom lacks:
// - Node.prototype.contains (used when re-ordering children)
// - Text.prototype.data (Preact sets `el.data = s` for text updates)
const nodeProto = Object.getPrototypeOf(doc.body) as UndomNode;
if (typeof nodeProto.contains !== "function") {
  nodeProto.contains = function contains(this: UndomNode, target: UndomNode | null): boolean {
    for (let node = target; node; node = node.parentNode) {
      if (node === this) return true;
    }
    return false;
  };
}

try {
  const textNode = doc.createTextNode("");
  if (!("data" in textNode)) {
    Object.defineProperty(Object.getPrototypeOf(textNode), "data", {
      get(this: UndomNode) {
        return this.nodeValue;
      },
      set(this: UndomNode, value: string | null) {
        this.nodeValue = value;
      },
    });
  }
} catch {
  // Ignore when the runtime defines non-configurable text prototypes.
}

const root = doc.createElement("root");
doc.body.appendChild(root);

let flushPending: (() => void) | null = null;
options.debounceRendering = (cb) => {
  if (flushPending) return;
  flushPending = cb;
  void Promise.resolve().then(() => {
    const run = flushPending;
    if (!run) return;
    flushPending = null;
    run();
    if (typeof $metrix !== "undefined") $metrix.invalidate();
  });
};

// undom uppercases nodeName, so C() carries the component name in `xtype`.
// Numbers, booleans and objects lose their types as DOM attributes, so C() stashes
// them in xpropRegistry and passes an `xprops` id instead.
let xpropSeq = 0;
const xpropRegistry = new Map<string, Record<string, unknown>>();

type ComponentFn<P> = (props: P) => ComponentChildren;

export function C<P>(
  type: ComponentFn<P>,
  props?: P | null,
  ...children: ComponentChildren[]
): ComponentChildren;
export function C(
  type: string,
  props?: Record<string, unknown> | null,
  ...children: ComponentChildren[]
): ComponentChildren;
export function C(
  type: string | ComponentFn<Record<string, unknown>>,
  props?: Record<string, unknown> | null,
  ...children: ComponentChildren[]
): ComponentChildren {
  if (typeof type === "function") {
    return h(type as FunctionComponent<Record<string, unknown>>, props ?? null, ...children);
  }
  const scalar: Record<string, unknown> = {};
  const complex: Record<string, unknown> = {};
  for (const key of Object.keys(props ?? {})) {
    const value = props?.[key];
    if (value === null || value === undefined) continue;
    if (key === "key") {
      // Preserve `key` for Preact's keyed reconciliation and mirror it in `xkey` for the host tree.
      scalar.key = value;
      scalar.xkey = value;
      continue;
    }
    if (typeof value === "boolean" || typeof value === "object" || typeof value === "number")
      complex[key] = value;
    else scalar[key] = value;
  }
  if (Object.keys(complex).length > 0) {
    const id = `xp${++xpropSeq}`;
    xpropRegistry.set(id, complex);
    scalar.xprops = id;
  }
  return h(type, { ...scalar, xtype: type }, ...children);
}

const EVENT_NAME: Record<string, string> = {
  onInput: "onChange",
};

const SKIP_OWN = new Set([
  "nodeType",
  "nodeName",
  "childNodes",
  "attributes",
  "__handlers",
  "style",
  "parentNode",
  "__e",
  "__a",
  "namespace",
  "xtype",
  "xprops",
  "xkey",
  "ownerSVGElement",
  "data",
  "innerHTML",
]);

function domToTree(el: UndomNode | null, usedProps: Set<string>): TreeNode | string | null {
  if (el == null) return null;
  if (el.nodeType === 3) return el.data != null ? el.data : (el.nodeValue ?? "");
  const props: Record<string, unknown> = {};
  let key: string | undefined;
  for (const prop of Object.keys(el)) {
    if (SKIP_OWN.has(prop)) continue;
    const value = el[prop];
    if (value === undefined || typeof value === "function") continue;
    if (value !== null && typeof value === "object") continue;
    props[prop] = value;
  }
  for (const attr of el.attributes) {
    if (
      attr.name === "xtype" ||
      attr.name === "xprops" ||
      attr.name === "key" ||
      attr.name in props
    )
      continue;
    if (attr.name === "xkey") {
      key = attr.value;
      continue;
    }
    props[attr.name] = attr.value;
  }
  const xid = el.getAttributeNS(null, "xprops");
  if (xid && xpropRegistry.has(xid)) {
    usedProps.add(xid);
    Object.assign(props, xpropRegistry.get(xid));
  }
  if (el.__e) {
    for (const eventKey of Object.keys(el.__e)) {
      const fn = el.__e[eventKey];
      if (typeof fn !== "function") continue;
      props[EVENT_NAME[eventKey] ?? eventKey] = fn;
    }
  }
  const node: TreeNode = {
    type:
      el.getAttributeNS(null, "xtype") ||
      el.nodeName.charAt(0) + el.nodeName.slice(1).toLowerCase(),
    props,
    children: [],
  };
  if (key) node.key = key;
  for (const child of el.childNodes) {
    const rendered = domToTree(child, usedProps);
    if (rendered === null || rendered === undefined) continue;
    node.children.push(rendered);
  }
  return node;
}

export function renderRootChildren(vnode: ComponentChildren): Array<TreeNode | string> {
  if (flushPending) {
    const run = flushPending;
    flushPending = null;
    run();
  }
  render(vnode, root as unknown as Element);
  const children: Array<TreeNode | string> = [];
  const usedProps = new Set<string>();
  for (const child of root.childNodes) {
    const node = domToTree(child, usedProps);
    if (node !== null && node !== undefined) children.push(node);
  }
  for (const id of xpropRegistry.keys()) {
    if (!usedProps.has(id)) xpropRegistry.delete(id);
  }
  return children;
}

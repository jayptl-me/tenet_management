import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import React, { act, useState } from 'react';
import type { Root } from 'react-dom/client';
import { useApiLoadingStore } from '@/store/apiLoading';
import { SearchableSelect } from './SearchableSelect';
import { ResourceSelect } from './ResourceSelect';

// Ensure hoisted root react-dom resolves the same React instance as apps/web
// when running under bun:test in a monorepo.
try {
  const rootRequire = createRequire(path.resolve(import.meta.dir, '../../../../../package.json'));
  const rootReactPath = rootRequire.resolve('react');
  mock.module(rootReactPath, () => React);
} catch {
  // Single React instance in workspace
}

const { createRoot } = await import('react-dom/client');

// ---------------------------------------------------------------------------
// Minimal DOM shim for running React 19 createRoot tests in bun:test without
// adding external DOM packages to the workspace lockfile.
// ---------------------------------------------------------------------------

type EventHandler = (event: FakeEvent) => void;

class FakeEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  propagationStopped = false;
  target: FakeNode | null = null;
  currentTarget: FakeNode | null = null;

  constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
    this.type = type;
    this.bubbles = init?.bubbles ?? false;
    this.cancelable = init?.cancelable ?? false;
  }

  preventDefault(): void {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.propagationStopped = true;
  }
}

class FakeNode {
  nodeType: number;
  nodeName: string;
  ownerDocument: FakeDocument | null = null;
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  private listeners = new Map<string, Set<EventHandler>>();

  constructor(nodeType: number, nodeName: string, ownerDocument: FakeDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get parentElement(): FakeElement | null {
    return this.parentNode instanceof FakeElement ? this.parentNode : null;
  }

  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): FakeNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get nextSibling(): FakeNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
  }

  get previousSibling(): FakeNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null;
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join('');
  }

  set textContent(val: string) {
    for (const child of this.childNodes) {
      child.parentNode = null;
    }
    this.childNodes = [];
    if (val) {
      this.appendChild(new FakeText(val, this.ownerDocument));
    }
  }

  appendChild<T extends FakeNode>(child: T): T {
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends FakeNode>(newNode: T, refNode: FakeNode | null): T {
    if (!refNode) return this.appendChild(newNode);
    if (newNode.parentNode) {
      newNode.parentNode.removeChild(newNode);
    }
    const idx = this.childNodes.indexOf(refNode);
    if (idx === -1) return this.appendChild(newNode);
    newNode.parentNode = this;
    this.childNodes.splice(idx, 0, newNode);
    return newNode;
  }

  removeChild<T extends FakeNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  contains(other: FakeNode | null): boolean {
    let cur: FakeNode | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  addEventListener(type: string, listener: EventHandler): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventHandler): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: FakeEvent): boolean {
    if (!event.target) event.target = this;
    dispatchEventAlongAncestors(this, event);
    return !event.defaultPrevented;
  }

  fireListeners(event: FakeEvent): void {
    const set = this.listeners.get(event.type);
    if (!set) return;
    for (const fn of Array.from(set)) {
      fn(event);
    }
  }
}

function dispatchEventAlongAncestors(start: FakeNode, event: FakeEvent): void {
  let cur: FakeNode | null = start;
  while (cur) {
    event.currentTarget = cur;
    cur.fireListeners(event);
    if (!event.bubbles || event.propagationStopped) break;
    cur = cur.parentNode;
  }
}

class FakeText extends FakeNode {
  private _data: string;

  constructor(data: string, ownerDocument: FakeDocument | null) {
    super(3, '#text', ownerDocument);
    this._data = data;
  }

  get data(): string {
    return this._data;
  }

  set data(val: string) {
    this._data = String(val);
  }

  get nodeValue(): string {
    return this._data;
  }

  set nodeValue(val: string) {
    this._data = String(val);
  }

  override get textContent(): string {
    return this._data;
  }

  override set textContent(val: string) {
    this._data = String(val);
  }
}

class FakeElement extends FakeNode {
  tagName: string;
  style: Record<string, string> = {};
  private attrs = new Map<string, string>();
  private _value = '';
  disabled = false;
  tabIndex = 0;

  constructor(tagName: string, ownerDocument: FakeDocument | null) {
    const upper = tagName.toUpperCase();
    super(1, upper, ownerDocument);
    this.tagName = upper;
  }

  get id(): string {
    return this.attrs.get('id') ?? '';
  }

  set id(val: string) {
    this.attrs.set('id', val);
  }

  get className(): string {
    return this.attrs.get('class') ?? '';
  }

  set className(val: string) {
    this.attrs.set('class', val);
  }

  get type(): string {
    return this.attrs.get('type') ?? '';
  }

  set type(val: string) {
    this.attrs.set('type', val);
  }

  get value(): string {
    return this._value;
  }

  set value(val: string) {
    this._value = String(val);
  }

  get children(): FakeElement[] {
    return this.childNodes.filter((n): n is FakeElement => n instanceof FakeElement);
  }

  setAttribute(name: string, val: string): void {
    this.attrs.set(name, String(val));
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  focus(): void {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
  }

  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = null;
    }
  }

  click(): void {
    this.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true }));
  }

  querySelectorAll(selector: string): FakeElement[] {
    const results: FakeElement[] = [];
    const visit = (node: FakeNode) => {
      for (const child of node.childNodes) {
        if (child instanceof FakeElement) {
          if (matchesSimpleSelector(child, selector)) {
            results.push(child);
          }
          visit(child);
        }
      }
    };
    visit(this);
    return results;
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function matchesSimpleSelector(el: FakeElement, selector: string): boolean {
  const attrMatch = selector.match(/^([a-zA-Z0-9_-]*)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
  if (attrMatch) {
    const [, tag, attr, expected] = attrMatch;
    if (tag && el.tagName !== tag.toUpperCase()) return false;
    if (expected !== undefined) return el.getAttribute(attr) === expected;
    return el.hasAttribute(attr);
  }
  return el.tagName === selector.toUpperCase();
}

class FakeDocument extends FakeNode {
  body: FakeElement;
  documentElement: FakeElement;
  activeElement: FakeElement | null = null;
  defaultView: unknown = null;

  constructor() {
    super(9, '#document', null);
    this.ownerDocument = this;
    this.documentElement = new FakeElement('html', this);
    this.body = new FakeElement('body', this);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
  }

  createElement(tagName: string): FakeElement {
    return new FakeElement(tagName, this);
  }

  createElementNS(_ns: string, tagName: string): FakeElement {
    return new FakeElement(tagName, this);
  }

  createTextNode(text: string): FakeText {
    return new FakeText(text, this);
  }
}

interface InstalledDom {
  document: FakeDocument;
  container: FakeElement;
  cleanup: () => void;
}

class FakeIFrameElement extends FakeElement {}

function installDom(): InstalledDom {
  const g = globalThis as Record<string, unknown>;
  const prev = {
    window: g.window,
    document: g.document,
    Node: g.Node,
    Element: g.Element,
    HTMLElement: g.HTMLElement,
    HTMLInputElement: g.HTMLInputElement,
    HTMLIFrameElement: g.HTMLIFrameElement,
    Event: g.Event,
    MouseEvent: g.MouseEvent,
    IS_REACT_ACT_ENVIRONMENT: g.IS_REACT_ACT_ENVIRONMENT,
  };

  const doc = new FakeDocument();
  const fakeWindow = {
    document: doc,
    addEventListener: doc.addEventListener.bind(doc),
    removeEventListener: doc.removeEventListener.bind(doc),
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeElement,
    HTMLIFrameElement: FakeIFrameElement,
    Event: FakeEvent,
    MouseEvent: FakeEvent,
  };
  doc.defaultView = fakeWindow;

  g.window = fakeWindow;
  g.document = doc;
  g.Node = FakeNode;
  g.Element = FakeElement;
  g.HTMLElement = FakeElement;
  g.HTMLInputElement = FakeElement;
  g.HTMLIFrameElement = FakeIFrameElement;
  g.Event = FakeEvent;
  g.MouseEvent = FakeEvent;
  g.IS_REACT_ACT_ENVIRONMENT = true;

  const container = doc.createElement('div');
  doc.body.appendChild(container);

  return {
    document: doc,
    container,
    cleanup: () => {
      g.window = prev.window;
      g.document = prev.document;
      g.Node = prev.Node;
      g.Element = prev.Element;
      g.HTMLElement = prev.HTMLElement;
      g.HTMLInputElement = prev.HTMLInputElement;
      g.HTMLIFrameElement = prev.HTMLIFrameElement;
      g.Event = prev.Event;
      g.MouseEvent = prev.MouseEvent;
      g.IS_REACT_ACT_ENVIRONMENT = prev.IS_REACT_ACT_ENVIRONMENT;
    },
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function extractRequestInfo(
  input: RequestInfo | URL,
  init?: RequestInit,
): { url: string; signal?: AbortSignal } {
  if (typeof input === 'string') {
    return { url: input, signal: init?.signal ?? undefined };
  }
  if (input instanceof URL) {
    return { url: input.toString(), signal: init?.signal ?? undefined };
  }
  return { url: input.url, signal: input.signal ?? init?.signal ?? undefined };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SearchableSelect', () => {
  let dom: InstalledDom;
  let root: Root | null = null;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    dom = installDom();
    originalFetch = globalThis.fetch;
    useApiLoadingStore.setState({
      activeRequests: 0,
      isSlowLoading: false,
      isServerWaking: false,
    });
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    globalThis.fetch = originalFetch;
    dom.cleanup();
  });

  it('fires exactly 1 api.get request across 20 parent re-renders with inline labelKey and sublabelFn and never flashes Loading...', async () => {
    const floorItems = [
      { _id: 'f1', label: 'Ground Floor', floorNumber: 0 },
      { _id: 'f2', label: 'First Floor', floorNumber: 1 },
    ];

    const fetchSpy = mock((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(jsonResponse({ success: true, data: floorItems })),
    );
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    const loadingSnapshots: boolean[] = [];

    function ParentHarness({ tick }: { tick: number }) {
      const [selected, setSelected] = useState('f1');

      return (
        <div>
          <span data-testid="tick">{tick}</span>
          <ResourceSelect<{ _id: string; label: string; floorNumber: number }>
            label="Floor"
            endpoint="floors"
            value={selected}
            onChange={(val) => setSelected(val)}
            valueKey="_id"
            labelKey={(item) => `${item.label} (#${item.floorNumber})`}
            sublabelFn={(item) => `Floor index ${item.floorNumber}`}
            dataPath="data"
          />
        </div>
      );
    }

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(<ParentHarness tick={0} />);
    });
    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    expect(trigger?.textContent).toContain('Ground Floor (#0)');
    expect(trigger?.textContent).not.toContain('Loading...');

    // Re-render parent 20 times with freshly allocated inline callbacks each time
    for (let i = 1; i <= 20; i++) {
      await act(async () => {
        root?.render(<ParentHarness tick={i} />);
      });
      const btn = dom.container.querySelector('button[aria-haspopup="listbox"]');
      loadingSnapshots.push(Boolean(btn?.textContent.includes('Loading...')));
    }
    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(loadingSnapshots.every((isLoading) => !isLoading)).toBe(true);
    expect(trigger?.textContent).toContain('Ground Floor (#0)');
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
  });

  it('updates rendered option labels from cached rawItems when labelKey or sublabelFn behavior changes without refetching', async () => {
    const items = [
      { _id: 't1', name: 'Aarav', roomNumber: '101' },
      { _id: 't2', name: 'Diya', roomNumber: '102' },
    ];

    const fetchSpy = mock(() => Promise.resolve(jsonResponse({ data: items })));
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    function DynamicFormatterHarness({ prefix }: { prefix: string }) {
      return (
        <SearchableSelect<{ _id: string; name: string; roomNumber: string }>
          label="Tenant"
          endpoint="tenants"
          value="t1"
          onChange={() => {}}
          labelKey={(item) => `${prefix}: ${item.name}`}
          sublabelFn={(item) => `${prefix} in Room ${item.roomNumber}`}
        />
      );
    }

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(<DynamicFormatterHarness prefix="Resident" />);
    });
    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    expect(trigger?.textContent).toContain('Resident: Aarav');

    // Open dropdown to verify option & sublabel text
    await act(async () => {
      trigger?.click();
    });
    let options = dom.container.querySelectorAll('button[role="option"]');
    expect(options[0]?.textContent).toContain('Resident: Aarav');
    expect(options[0]?.textContent).toContain('Resident in Room 101');

    // Update closed-over formatter state
    await act(async () => {
      root?.render(<DynamicFormatterHarness prefix="VIP" />);
    });
    await flushMicrotasks();

    // Still only 1 network request, but labels updated from rawItems
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(trigger?.textContent).toContain('VIP: Aarav');
    options = dom.container.querySelectorAll('button[role="option"]');
    expect(options[0]?.textContent).toContain('VIP: Aarav');
    expect(options[0]?.textContent).toContain('VIP in Room 101');
  });

  it('preserves nested _id/id value unwrapping and fallback label resolution', async () => {
    const items = [
      { _id: { _id: 'nested-1' }, name: 'Alpha' },
      { _id: { id: 'nested-2' }, roomNumber: '204' },
      { _id: 'plain-3' },
      { _id: '' },
    ];

    const fetchSpy = mock(() => Promise.resolve(jsonResponse({ data: items })));
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(
        <SearchableSelect label="Room" endpoint="rooms" value="nested-2" onChange={() => {}} />,
      );
    });
    await flushMicrotasks();

    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    expect(trigger?.textContent).toContain('204');

    await act(async () => {
      trigger?.click();
    });

    const options = dom.container.querySelectorAll('button[role="option"]');
    expect(options).toHaveLength(3);
    expect(options[0]?.textContent).toContain('Alpha');
    expect(options[1]?.textContent).toContain('204');
    expect(options[2]?.textContent).toContain('plain-3');
  });

  it('aborts the prior in-flight request on dynamic endpoint switch and ignores AbortError', async () => {
    const calls: Array<{
      url: string;
      signal?: AbortSignal;
      deferred: Deferred<Response>;
    }> = [];

    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const { url, signal } = extractRequestInfo(input, init);
      const deferred = createDeferred<Response>();
      signal?.addEventListener('abort', () => {
        deferred.reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
      calls.push({ url, signal, deferred });
      return deferred.promise;
    }) as typeof globalThis.fetch;

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(
        <SearchableSelect label="Room" endpoint="rooms?floor=1" value="" onChange={() => {}} />,
      );
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain('rooms?floor=1');
    expect(calls[0]?.signal?.aborted).toBe(false);

    // Switch endpoint before first request resolves
    await act(async () => {
      root?.render(
        <SearchableSelect label="Room" endpoint="rooms?floor=2" value="" onChange={() => {}} />,
      );
    });
    await flushMicrotasks();

    expect(calls).toHaveLength(2);
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(calls[1]?.url).toContain('rooms?floor=2');
    expect(calls[1]?.signal?.aborted).toBe(false);

    // Resolve second request
    await act(async () => {
      calls[1]?.deferred.resolve(jsonResponse({ data: [{ _id: 'r201', name: 'Room 201' }] }));
    });
    await flushMicrotasks();

    // Open dropdown and verify no error message is displayed and new option is present
    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    await act(async () => {
      trigger?.click();
    });

    expect(dom.container.textContent).not.toContain('Failed to load options');
    expect(dom.container.textContent).toContain('Room 201');
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
  });

  it('supports staticOptions mode without calling api.get', async () => {
    const fetchSpy = mock(() => Promise.resolve(jsonResponse({ data: [] })));
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(
        <SearchableSelect
          label="Status"
          options={[
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive', sublabel: 'Archived' },
          ]}
          value="active"
          onChange={() => {}}
        />,
      );
    });
    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(0);
    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    expect(trigger?.textContent).toContain('Active');
    expect(trigger?.textContent).not.toContain('Loading...');

    await act(async () => {
      trigger?.click();
    });
    const options = dom.container.querySelectorAll('button[role="option"]');
    expect(options).toHaveLength(2);
    expect(options[1]?.textContent).toContain('Archived');
  });

  it('displays Failed to load options on non-abort network errors', async () => {
    const fetchSpy = mock(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'Bad request' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    globalThis.fetch = fetchSpy as unknown as typeof globalThis.fetch;

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(
        <SearchableSelect label="Floors" endpoint="floors" value="" onChange={() => {}} />,
      );
    });
    await flushMicrotasks();

    const trigger = dom.container.querySelector('button[aria-haspopup="listbox"]');
    expect(trigger?.textContent).not.toContain('Loading...');

    await act(async () => {
      trigger?.click();
    });

    expect(dom.container.textContent).toContain('Failed to load options');
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
  });

  it('aborts in-flight fetch on unmount and keeps useApiLoadingStore counter balanced', async () => {
    const observedSignals: Array<AbortSignal | undefined> = [];

    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const { signal } = extractRequestInfo(input, init);
      observedSignals.push(signal);
      return new Promise<Response>((_resolve, reject) => {
        if (signal?.aborted) {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
          return;
        }
        signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    }) as typeof globalThis.fetch;

    root = createRoot(dom.container as unknown as HTMLElement);
    await act(async () => {
      root?.render(
        <SearchableSelect label="Tenants" endpoint="tenants" value="" onChange={() => {}} />,
      );
    });

    expect(observedSignals).toHaveLength(1);
    expect(observedSignals[0]?.aborted).toBe(false);
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);

    // Unmount mid-request
    await act(async () => {
      root?.unmount();
    });
    root = null;
    await flushMicrotasks();

    expect(observedSignals[0]?.aborted).toBe(true);
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
  });
});

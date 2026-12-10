import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { createRequire } from 'node:module';
import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SearchableSelect, buildSearchEndpoint } from './SearchableSelect';
import { ResourceSelect } from './ResourceSelect';

// Hoisted root react-dom (19.2.4) otherwise resolves root react (19.3.1) instead of
// apps/web's react (19.2.4) under bun test. Pin root react to apps/web's instance first.
const localRequire = createRequire(import.meta.url);
try {
  const rootReactPath = localRequire.resolve('../../../../../node_modules/react');
  mock.module(rootReactPath, () => React);
} catch {
  // Single react copy in node_modules; no aliasing needed.
}
const { createRoot } = await import('react-dom/client');

// ── Minimal DOM harness for React 19 createRoot in bun:test ──────────────

class FakeNode {
  nodeType: number;
  nodeName: string;
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  ownerDocument: FakeDocument | null = null;
  private listeners = new Map<string, Set<(event: unknown) => void>>();

  constructor(nodeType: number, nodeName: string, ownerDocument: FakeDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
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

  set textContent(value: string) {
    this.childNodes.forEach((child) => {
      child.parentNode = null;
    });
    this.childNodes = [];
    if (value) {
      this.appendChild(new FakeText(value, this.ownerDocument));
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

  insertBefore<T extends FakeNode>(child: T, referenceNode: FakeNode | null): T {
    if (!referenceNode) return this.appendChild(child);
    if (child.parentNode) {
      child.parentNode.removeChild(child);
    }
    const idx = this.childNodes.indexOf(referenceNode);
    if (idx < 0) return this.appendChild(child);
    child.parentNode = this;
    this.childNodes.splice(idx, 0, child);
    return child;
  }

  removeChild<T extends FakeNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) {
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

  addEventListener(type: string, listener: (event: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: {
    type: string;
    target?: unknown;
    currentTarget?: unknown;
    bubbles?: boolean;
  }): boolean {
    const ev = event as Record<string, unknown>;
    if (!ev.target) ev.target = this;
    const path: FakeNode[] = [this];
    let parent = this.parentNode;
    while (parent) {
      path.push(parent);
      parent = parent.parentNode;
    }
    for (const current of path) {
      ev.currentTarget = current;
      const handlers = current.listeners.get(event.type);
      if (handlers) {
        for (const handler of Array.from(handlers)) {
          handler(ev);
        }
      }
      if (event.bubbles === false) break;
    }
    return true;
  }
}

class FakeText extends FakeNode {
  private _nodeValue: string;

  constructor(text: string, ownerDocument: FakeDocument | null) {
    super(3, '#text', ownerDocument);
    this._nodeValue = text;
  }

  get nodeValue(): string {
    return this._nodeValue;
  }

  set nodeValue(val: string) {
    this._nodeValue = val;
  }

  get data(): string {
    return this._nodeValue;
  }

  set data(val: string) {
    this._nodeValue = val;
  }

  override get textContent(): string {
    return this._nodeValue;
  }

  override set textContent(val: string) {
    this._nodeValue = val;
  }
}

class FakeElement extends FakeNode {
  tagName: string;
  attributes = new Map<string, string>();
  style: Record<string, string> = {};
  value = '';
  disabled = false;
  type = '';
  id = '';
  tabIndex = 0;

  constructor(tagName: string, ownerDocument: FakeDocument | null) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
  }

  get className(): string {
    return this.attributes.get('class') ?? '';
  }

  set className(val: string) {
    this.attributes.set('class', val);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === 'id') this.id = String(value);
    if (name === 'type') this.type = String(value);
    if (name === 'value') this.value = String(value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  focus(): void {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
  }

  blur(): void {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }

  querySelectorAll(predicate: (el: FakeElement) => boolean): FakeElement[] {
    const matches: FakeElement[] = [];
    const walk = (node: FakeNode) => {
      for (const child of node.childNodes) {
        if (child instanceof FakeElement) {
          if (predicate(child)) matches.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return matches;
  }
}

class FakeDocument extends FakeNode {
  defaultView: Record<string, unknown>;
  body: FakeElement;
  documentElement: FakeElement;
  activeElement: FakeElement | null = null;

  constructor(defaultView: Record<string, unknown>) {
    super(9, '#document', null);
    this.ownerDocument = this;
    this.defaultView = defaultView;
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

function installFakeDom(): { document: FakeDocument; cleanup: () => void } {
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    Element: globalThis.Element,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT,
  };

  class FakeIFrameElement extends FakeElement {}

  const fakeWindow: Record<string, unknown> = {
    Event: globalThis.Event,
    MouseEvent: globalThis.MouseEvent ?? globalThis.Event,
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeElement,
    HTMLIFrameElement: FakeIFrameElement,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const fakeDocument = new FakeDocument(fakeWindow);
  fakeWindow.document = fakeDocument;

  Object.assign(globalThis, {
    window: fakeWindow,
    document: fakeDocument,
    Node: FakeNode,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  return {
    document: fakeDocument,
    cleanup: () => {
      Object.assign(globalThis, prevGlobals);
    },
  };
}

function getReactProps(el: FakeElement): Record<string, unknown> {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  return key ? ((el as unknown as Record<string, unknown>)[key] as Record<string, unknown>) : {};
}

async function flushMicrotasks(ticks = 3): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

// ── Tests ────────────────────────────────────────────────────────────────

describe('buildSearchEndpoint', () => {
  it('returns the original endpoint when search is empty or whitespace', () => {
    expect(buildSearchEndpoint('rooms?limit=100&isActive=true', '')).toBe(
      'rooms?limit=100&isActive=true',
    );
    expect(buildSearchEndpoint('rooms?limit=100&isActive=true', '   ')).toBe(
      'rooms?limit=100&isActive=true',
    );
  });

  it('appends search with URLSearchParams to bare endpoints and parameterized endpoints', () => {
    expect(buildSearchEndpoint('tenants', 'rahul')).toBe('tenants?search=rahul');
    expect(buildSearchEndpoint('rooms?limit=100&isActive=true', '202')).toBe(
      'rooms?limit=100&isActive=true&search=202',
    );
    expect(buildSearchEndpoint('rooms?limit=100&search=old', '303')).toBe(
      'rooms?limit=100&search=303',
    );
  });
});

describe('SearchableSelect and ResourceSelect', () => {
  let dom: ReturnType<typeof installFakeDom>;
  let container: FakeElement;
  let root: Root;
  let queryClient: QueryClient;
  const originalApiGet = api.get;

  beforeEach(() => {
    dom = installFakeDom();
    container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    root = createRoot(container as unknown as HTMLElement);
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
  });

  afterEach(async () => {
    api.get = originalApiGet;
    await act(async () => {
      root.unmount();
    });
    queryClient.clear();
    dom.cleanup();
  });

  function mockApiGet(handler: (endpoint: string) => Promise<unknown>) {
    const calls: string[] = [];
    const fn = mock((endpoint: string) => {
      calls.push(endpoint);
      return {
        json: () => handler(endpoint),
      };
    });
    api.get = fn as unknown as typeof api.get;
    return { calls, fn };
  }

  it('deduplicates concurrent TanStack Query fetches for identical endpoints', async () => {
    const { calls } = mockApiGet(async () => ({
      success: true,
      data: [
        { _id: 'r1', roomNumber: '101', sharingType: 2 },
        { _id: 'r2', roomNumber: '102', sharingType: 3 },
      ],
    }));

    await act(async () => {
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(
            'div',
            null,
            React.createElement(SearchableSelect, {
              label: 'Room A',
              endpoint: 'rooms?limit=100&isActive=true',
              value: 'r1',
              onChange: () => {},
              labelKey: 'roomNumber',
            }),
            React.createElement(SearchableSelect, {
              label: 'Room B',
              endpoint: 'rooms?limit=100&isActive=true',
              value: 'r2',
              onChange: () => {},
              labelKey: 'roomNumber',
            }),
          ),
        ),
      );
    });
    await flushMicrotasks();

    expect(calls).toEqual(['rooms?limit=100&isActive=true']);
    const buttons = container.querySelectorAll((el) => el.tagName === 'BUTTON');
    expect(buttons[0]?.textContent).toContain('101');
    expect(buttons[1]?.textContent).toContain('102');
  });

  it('does not refetch or reset loading when inline labelKey and sublabelFn change across renders', async () => {
    const { calls } = mockApiGet(async () => ({
      success: true,
      data: [{ _id: 't1', name: 'Aarav', roomNumber: '204' }],
    }));

    const renderWithInlineCallbacks = async (tick: number) => {
      await act(async () => {
        root.render(
          React.createElement(
            QueryClientProvider,
            { client: queryClient },
            React.createElement(SearchableSelect, {
              label: 'Tenant',
              endpoint: 'tenants',
              value: 't1',
              onChange: () => {},
              labelKey: (item) => `${String(item.name)} (#${tick})`,
              sublabelFn: (item) => `Room ${String(item.roomNumber)}`,
            }),
          ),
        );
      });
      await flushMicrotasks();
    };

    await renderWithInlineCallbacks(1);
    expect(calls).toEqual(['tenants']);
    expect(container.textContent).toContain('Aarav (#1)');
    expect(container.textContent).not.toContain('Loading...');

    await renderWithInlineCallbacks(2);
    await renderWithInlineCallbacks(3);

    expect(calls).toEqual(['tenants']);
    expect(container.textContent).toContain('Aarav (#3)');
    expect(container.textContent).not.toContain('Loading...');
  });

  it('debounces server search with URLSearchParams and preserves the selected label when filtered out', async () => {
    const { calls } = mockApiGet(async (endpoint) => {
      if (endpoint.includes('search=202')) {
        return {
          success: true,
          data: [{ _id: 'r2', roomNumber: '202' }],
        };
      }
      return {
        success: true,
        data: [{ _id: 'r1', roomNumber: '101' }],
      };
    });

    await act(async () => {
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(SearchableSelect, {
            label: 'Room',
            endpoint: 'rooms?limit=100&isActive=true',
            value: 'r1',
            onChange: () => {},
            labelKey: 'roomNumber',
          }),
        ),
      );
    });
    await flushMicrotasks();

    const trigger = container.querySelectorAll((el) => el.tagName === 'BUTTON')[0]!;
    expect(trigger.textContent).toContain('101');

    // Open dropdown
    await act(async () => {
      const onClick = getReactProps(trigger).onClick as (() => void) | undefined;
      onClick?.();
    });

    const input = container.querySelectorAll((el) => el.tagName === 'INPUT')[0]!;
    expect(input).toBeDefined();

    // Type '202' — should not fetch immediately before the 250ms debounce
    await act(async () => {
      const onChange = getReactProps(input).onChange as
        ((e: { target: { value: string } }) => void) | undefined;
      onChange?.({ target: { value: '202' } });
    });
    expect(calls).toEqual(['rooms?limit=100&isActive=true']);

    // Wait past the 250ms debounce window
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await flushMicrotasks();

    expect(calls).toEqual([
      'rooms?limit=100&isActive=true',
      'rooms?limit=100&isActive=true&search=202',
    ]);

    // Dropdown shows the server-searched option '202', while the trigger button
    // still preserves the previously matched selected label '101'.
    const optionButtons = container.querySelectorAll(
      (el) => el.tagName === 'BUTTON' && el.getAttribute('role') === 'option',
    );
    expect(optionButtons.map((b) => b.textContent)).toEqual(['202']);
    expect(trigger.textContent).toContain('101');
  });

  it('forwards static options through ResourceSelect without firing any network request', async () => {
    const { calls } = mockApiGet(async () => ({ success: true, data: [] }));

    await act(async () => {
      root.render(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(ResourceSelect, {
            label: 'Room',
            endpoint: 'rooms?limit=100&isActive=true',
            options: [
              { value: 'r1', label: '101 (2-share)' },
              { value: 'r2', label: '102 (3-share)' },
            ],
            value: 'r2',
            onChange: () => {},
          }),
        ),
      );
    });
    await flushMicrotasks();

    expect(calls).toEqual([]);
    const trigger = container.querySelectorAll((el) => el.tagName === 'BUTTON')[0]!;
    expect(trigger.textContent).toContain('102 (3-share)');
  });
});

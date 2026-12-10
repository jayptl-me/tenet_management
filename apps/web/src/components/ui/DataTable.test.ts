import { describe, expect, it } from 'bun:test';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { DataTable, type DataTableColumn } from './DataTable';

interface Row {
  id: string;
  name: string;
}

const COLUMNS: DataTableColumn<Row>[] = [
  { header: 'Name', accessor: 'name' },
  { header: 'ID', accessor: 'id' },
];

const SAMPLE_ROWS: Row[] = [
  { id: 't-1', name: 'Aarav Sharma' },
  { id: 't-2', name: 'Diya Patel' },
];

type ElementWithProps = ReactElement<{
  children?: ReactNode;
  className?: string;
  role?: string;
  'aria-busy'?: boolean;
}>;

/**
 * Traverses a rendered React element tree (expanding pure function components
 * like SkeletonRow / MobileCardSkeleton) and collects elements and text nodes.
 */
function walk(
  node: ReactNode,
  onElement: (el: ElementWithProps) => void,
  onText: (text: string) => void,
) {
  if (node == null || typeof node === 'boolean') return;
  if (typeof node === 'string' || typeof node === 'number') {
    onText(String(node));
    return;
  }
  if (Array.isArray(node)) {
    for (const child of node) walk(child, onElement, onText);
    return;
  }
  if (isValidElement(node)) {
    const el = node as ElementWithProps;
    onElement(el);
    if (typeof el.type === 'function') {
      const rendered = (el.type as (props: Record<string, unknown>) => ReactNode)(
        el.props as Record<string, unknown>,
      );
      walk(rendered, onElement, onText);
      return;
    }
    walk(el.props.children, onElement, onText);
  }
}

function inspectTree(root: ReactNode) {
  const elements: ElementWithProps[] = [];
  const texts: string[] = [];
  walk(
    root,
    (el) => elements.push(el),
    (text) => texts.push(text),
  );
  return { elements, text: texts.join(' ') };
}

describe('DataTable loading and refreshing states', () => {
  it('renders 5 desktop SkeletonRow items and 3 MobileCardSkeleton cards on cold load', () => {
    const tree = DataTable({
      columns: COLUMNS,
      data: [],
      keyExtractor: (r) => r.id,
      isLoading: true,
      animate: false,
      mobileCardRenderer: (r) => createElement('div', null, r.name),
    });

    const { elements } = inspectTree(tree);
    const skeletonRows = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'SkeletonRow',
    );
    const mobileSkeletons = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'MobileCardSkeleton',
    );
    const progressBars = elements.filter((el) => el.props.role === 'progressbar');

    expect(skeletonRows.length).toBe(5);
    expect(mobileSkeletons.length).toBe(3);
    expect(progressBars.length).toBe(0);
  });

  it('keeps existing rows visible with reduced-motion-safe refresh cue when isRefreshing is true', () => {
    const tree = DataTable({
      columns: COLUMNS,
      data: SAMPLE_ROWS,
      keyExtractor: (r) => r.id,
      isLoading: false,
      isRefreshing: true,
      animate: false,
      mobileCardRenderer: (r) => createElement('div', null, r.name),
    });

    const { elements, text } = inspectTree(tree);
    const skeletonRows = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'SkeletonRow',
    );
    const mobileSkeletons = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'MobileCardSkeleton',
    );
    const progressBars = elements.filter((el) => el.props.role === 'progressbar');
    const tbody = elements.find((el) => el.type === 'tbody');
    const hasReducedMotionAnimate = elements.some((el) =>
      (el.props.className ?? '').includes('motion-reduce:animate-none'),
    );

    expect(text).toContain('Aarav Sharma');
    expect(text).toContain('Diya Patel');
    expect(skeletonRows.length).toBe(0);
    expect(mobileSkeletons.length).toBe(0);
    // One progressbar for mobile card view + one for desktop table
    expect(progressBars.length).toBe(2);
    expect(tbody?.props['aria-busy']).toBe(true);
    expect(tbody?.props.className).toContain('opacity-60');
    expect(tbody?.props.className).toContain('motion-reduce:transition-none');
    expect(hasReducedMotionAnimate).toBe(true);
  });

  it('does not flash skeletons when isLoading is true but rows already exist', () => {
    const tree = DataTable({
      columns: COLUMNS,
      data: SAMPLE_ROWS,
      keyExtractor: (r) => r.id,
      isLoading: true,
      animate: false,
      mobileCardRenderer: (r) => createElement('div', null, r.name),
    });

    const { elements, text } = inspectTree(tree);
    const skeletonRows = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'SkeletonRow',
    );
    const mobileSkeletons = elements.filter(
      (el) => typeof el.type === 'function' && el.type.name === 'MobileCardSkeleton',
    );

    expect(text).toContain('Aarav Sharma');
    expect(text).toContain('Diya Patel');
    expect(skeletonRows.length).toBe(0);
    expect(mobileSkeletons.length).toBe(0);
  });

  it('renders empty state when not loading and no rows exist', () => {
    const tree = DataTable({
      columns: COLUMNS,
      data: [],
      keyExtractor: (r) => r.id,
      isLoading: false,
      animate: false,
    });

    const { elements, text } = inspectTree(tree);
    const progressBars = elements.filter((el) => el.props.role === 'progressbar');

    expect(text).toContain('No data found');
    expect(progressBars.length).toBe(0);
  });
});

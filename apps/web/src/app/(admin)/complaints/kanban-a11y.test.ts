import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const COMPLAINTS_PAGE = readFileSync(resolve(import.meta.dir, 'page.tsx'), 'utf8');

function extractBlock(source: string, startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf(endMarker, start);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('complaints Kanban keyboard and single-pointer accessibility', () => {
  it('registers KeyboardSensor with a column-stepping coordinateGetter alongside PointerSensor', () => {
    expect(COMPLAINTS_PAGE).toContain('KeyboardSensor');
    expect(COMPLAINTS_PAGE).toContain('KeyboardCode');
    expect(COMPLAINTS_PAGE).toMatch(
      /useSensors\([\s\S]*?useSensor\(PointerSensor[\s\S]*?useSensor\(KeyboardSensor,\s*\{[\s\S]*?coordinateGetter:\s*kanbanKeyboardCoordinates/,
    );
    expect(COMPLAINTS_PAGE).toContain('context.droppableRects.get(status)');
  });

  it('adopts shared ActionMenu in KanbanCard for single-pointer status moves and Quick Resolve', () => {
    expect(COMPLAINTS_PAGE).toContain("from '@/components/ui/ActionMenu'");
    const cardBlock = extractBlock(
      COMPLAINTS_PAGE,
      'function KanbanCard(',
      '// ── Main Page Component',
    );
    expect(cardBlock).toContain('<ActionMenu');
    expect(cardBlock).toContain('label="Move"');
    expect(cardBlock).toContain('triggerAriaLabel={`Move status for ${complaint.title}`}');
    expect(cardBlock).toContain('Move to ${kanbanMeta[status]?.label ?? status}');
    expect(cardBlock).toContain("label: 'Quick Resolve'");
    expect(cardBlock).toContain('disabled: isUpdatingStatus');
  });

  it('attaches drag listeners to a dedicated drag-handle button instead of the outer card div', () => {
    const cardBlock = extractBlock(
      COMPLAINTS_PAGE,
      'function KanbanCard(',
      '// ── Main Page Component',
    );
    const outerDivMatch = cardBlock.match(/return \(\s*<div\b[\s\S]*?>/);
    expect(outerDivMatch).not.toBeNull();
    const outerDiv = outerDivMatch?.[0] ?? '';
    expect(outerDiv).toContain('ref={setNodeRef}');
    expect(outerDiv).not.toContain('{...listeners}');
    expect(outerDiv).not.toContain('{...attributes}');

    const handleButtonMatch = cardBlock.match(
      /<button\b[\s\S]*?ref=\{setActivatorNodeRef\}[\s\S]*?<\/button>/,
    );
    expect(handleButtonMatch).not.toBeNull();
    const handleButton = handleButtonMatch?.[0] ?? '';
    expect(handleButton).toContain('type="button"');
    expect(handleButton).toContain('{...listeners}');
    expect(handleButton).toContain('{...attributes}');
    expect(handleButton).toContain('e.stopPropagation()');
    expect(handleButton).toContain('aria-label={`Drag complaint ${complaint.title}`}');
  });

  it('wires DndContext accessibility announcements and screenReaderInstructions', () => {
    expect(COMPLAINTS_PAGE).toMatch(
      /<DndContext[\s\S]*?accessibility=\{\{[\s\S]*?announcements:\s*dndAnnouncements,[\s\S]*?screenReaderInstructions:\s*KANBAN_SCREEN_READER_INSTRUCTIONS/,
    );
    expect(COMPLAINTS_PAGE).toContain('onDragStart({ active })');
    expect(COMPLAINTS_PAGE).toContain('onDragOver({ active, over })');
    expect(COMPLAINTS_PAGE).toContain('onDragEnd({ active, over })');
    expect(COMPLAINTS_PAGE).toContain('onDragCancel({ active })');
  });

  it('shares handleStatusMove with rollback, toast error reporting, and role="status" banner', () => {
    expect(COMPLAINTS_PAGE).toContain('const handleStatusMove = async (');
    expect(COMPLAINTS_PAGE).toContain('await handleStatusMove(complaint, newStatus);');
    expect(COMPLAINTS_PAGE).toContain('toast.error((await parseApiError(err)).message);');
    expect(COMPLAINTS_PAGE).toMatch(/writeResult\s*&&\s*\(\s*<div[\s\S]*?role="status"/);
  });
});

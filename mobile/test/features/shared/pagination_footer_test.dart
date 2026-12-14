import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/shared/widgets/pagination_footer.dart';

double _contrast(Color a, Color b) {
  final l1 = a.computeLuminance();
  final l2 = b.computeLuminance();
  final light = l1 > l2 ? l1 : l2;
  final dark = l1 > l2 ? l2 : l1;
  return (light + 0.05) / (dark + 0.05);
}

void main() {
  group('PaginatedListState', () {
    test('appends pages, deduplicates overlapping _id and id rows, and resets',
        () {
      const initial = PaginatedListState<Map<String, dynamic>>.initial();
      expect(initial.isEmpty, isTrue);
      expect(initial.hasMore, isFalse);

      final page1 = initial.withFirstPage(
        PaginatedResponse(
          items: [
            {'_id': 'a', 'title': 'First'},
            {'id': 'b', 'title': 'Second'},
          ],
          meta: const PaginationMeta(
            total: 4,
            page: 1,
            limit: 2,
            totalPages: 2,
          ),
        ),
      );
      expect(page1.loadedCount, 2);
      expect(page1.totalCount, 4);
      expect(page1.hasMore, isTrue);
      expect(page1.nextPage, 2);

      // Page 2 contains duplicate 'b' (offset shift) and new 'c', 'd'.
      final page2 = page1.withAppendedPage(
        PaginatedResponse(
          items: [
            {'id': 'b', 'title': 'Second (duplicate)'},
            {'_id': 'c', 'title': 'Third'},
            {'_id': 'd', 'title': 'Fourth'},
          ],
          meta: const PaginationMeta(
            total: 4,
            page: 2,
            limit: 2,
            totalPages: 2,
          ),
        ),
      );
      expect(page2.loadedCount, 4);
      expect(
        page2.items.map((e) => e['_id'] ?? e['id']).toList(),
        ['a', 'b', 'c', 'd'],
      );
      expect(page2.items[1]['title'], 'Second');
      expect(page2.hasMore, isFalse);

      // Pull-to-refresh resets to fresh page 1.
      final refreshed = page2.withFirstPage(
        PaginatedResponse(
          items: [
            {'_id': 'z', 'title': 'Newest'},
          ],
          meta: const PaginationMeta(
            total: 5,
            page: 1,
            limit: 2,
            totalPages: 3,
          ),
        ),
      );
      expect(refreshed.loadedCount, 1);
      expect(refreshed.items.first['_id'], 'z');
      expect(refreshed.nextPage, 2);
    });

    test('withLoadMoreError preserves loaded items and clears loading flag',
        () {
      final state = const PaginatedListState<Map<String, dynamic>>.initial()
          .withFirstPage(
            PaginatedResponse(
              items: [
                {'_id': 'a'},
              ],
              meta: const PaginationMeta(
                total: 3,
                page: 1,
                limit: 1,
                totalPages: 3,
              ),
            ),
          )
          .startingLoadMore()
          .withLoadMoreError('Network unavailable');

      expect(state.isLoadingMore, isFalse);
      expect(state.loadMoreError, 'Network unavailable');
      expect(state.items, hasLength(1));
      expect(state.hasMore, isTrue);
    });

    test('mapItems transforms entries without losing pagination metadata', () {
      final state = const PaginatedListState<Map<String, dynamic>>.initial()
          .withFirstPage(
        PaginatedResponse(
          items: [
            {'_id': '1', 'isRead': false},
          ],
          meta: const PaginationMeta(
            total: 10,
            page: 1,
            limit: 1,
            totalPages: 10,
          ),
        ),
      );

      final updated = state.mapItems((item) => {...item, 'isRead': true});
      expect(updated.items.first['isRead'], isTrue);
      expect(updated.meta.total, 10);
      expect(updated.hasMore, isTrue);
    });
  });

  group('PaginationFooter widget', () {
    Widget wrap(Widget child, {ThemeData? theme}) {
      return MaterialApp(
        theme: theme ??
            AppTheme.forMode(PortalThemeId.values.first, Brightness.light),
        home: Scaffold(body: Center(child: child)),
      );
    }

    testWidgets('renders Showing X of Y and triggers onLoadMore',
        (tester) async {
      var tapped = 0;
      await tester.pumpWidget(
        wrap(
          PaginationFooter(
            loadedCount: 20,
            totalCount: 48,
            hasMore: true,
            isLoadingMore: false,
            onLoadMore: () => tapped++,
          ),
        ),
      );

      expect(find.text('Showing 20 of 48'), findsOneWidget);
      expect(find.text('Load more'), findsOneWidget);

      await tester.tap(find.text('Load more'));
      await tester.pump();
      expect(tapped, 1);
    });

    testWidgets('renders inline spinner while loading more', (tester) async {
      await tester.pumpWidget(
        wrap(
          PaginationFooter(
            loadedCount: 20,
            totalCount: 48,
            hasMore: true,
            isLoadingMore: true,
            onLoadMore: () {},
          ),
        ),
      );

      expect(find.text('Showing 20 of 48'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text('Load more'), findsNothing);
    });

    testWidgets('renders inline error and Retry button on failure',
        (tester) async {
      var retried = 0;
      await tester.pumpWidget(
        wrap(
          PaginationFooter(
            loadedCount: 20,
            totalCount: 48,
            hasMore: true,
            isLoadingMore: false,
            error: 'Could not reach server',
            onLoadMore: () => retried++,
          ),
        ),
      );

      expect(find.text('Could not reach server'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pump();
      expect(retried, 1);
    });

    testWidgets('renders All records shown when complete', (tester) async {
      await tester.pumpWidget(
        wrap(
          PaginationFooter(
            loadedCount: 48,
            totalCount: 48,
            hasMore: false,
            isLoadingMore: false,
            onLoadMore: () {},
          ),
        ),
      );

      expect(find.text('Showing 48 of 48'), findsOneWidget);
      expect(find.text('All records shown'), findsOneWidget);
      expect(find.text('Load more'), findsNothing);
    });

    testWidgets('renders empty SizedBox when loadedCount is 0', (tester) async {
      await tester.pumpWidget(
        wrap(
          PaginationFooter(
            loadedCount: 0,
            totalCount: 0,
            hasMore: false,
            isLoadingMore: false,
            onLoadMore: () {},
          ),
        ),
      );

      expect(find.textContaining('Showing'), findsNothing);
      expect(find.text('Load more'), findsNothing);
    });

    testWidgets(
      'meets >= 4.5:1 contrast across all 6 themes in light and dark modes',
      (tester) async {
        final failures = <String>[];
        for (final preset in PortalThemeId.values) {
          for (final brightness in Brightness.values) {
            final theme = AppTheme.forMode(preset, brightness);
            await tester.pumpWidget(
              wrap(
                PaginationFooter(
                  loadedCount: 20,
                  totalCount: 48,
                  hasMore: true,
                  isLoadingMore: false,
                  onLoadMore: () {},
                ),
                theme: theme,
              ),
            );

            final footerContext =
                tester.element(find.byType(PaginationFooter));
            final tokens = AppTheme.tokensOf(footerContext);
            final button = tester.widget<OutlinedButton>(
              find.byType(OutlinedButton),
            );
            final fg = button.style?.foregroundColor?.resolve(const {}) ??
                tokens.text;
            final bg =
                button.style?.backgroundColor?.resolve(const {}) ?? tokens.bg;
            final buttonRatio = _contrast(fg, bg);
            if (buttonRatio < 4.5) {
              failures.add(
                '${preset.name} ${brightness.name} button contrast $buttonRatio',
              );
            }

            final mutedRatio = _contrast(tokens.muted, tokens.bg);
            if (mutedRatio < 4.5) {
              failures.add(
                '${preset.name} ${brightness.name} muted contrast $mutedRatio',
              );
            }
          }
        }
        expect(failures, isEmpty);
      },
    );
  });
}

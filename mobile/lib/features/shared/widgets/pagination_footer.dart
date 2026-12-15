import 'package:material_ui/material_ui.dart';

import '../../../core/network/paginated_response.dart';
import '../../../core/theme/app_theme.dart';

/// Default record identifier extractor for JSON map rows (`_id` or `id`).
String? defaultRecordId(dynamic item) {
  if (item is Map) {
    final raw = item['_id'] ?? item['id'];
    final id = raw?.toString().trim() ?? '';
    return id.isEmpty ? null : id;
  }
  return null;
}

/// Lightweight pagination state helper for `ConsumerStatefulWidget` screens.
class PaginatedListState<T> {
  const PaginatedListState({
    this.items = const [],
    this.meta = const PaginationMeta.empty(),
    this.isLoadingMore = false,
    this.loadMoreError,
  });

  const PaginatedListState.initial()
      : items = const [],
        meta = const PaginationMeta.empty(),
        isLoadingMore = false,
        loadMoreError = null;

  final List<T> items;
  final PaginationMeta meta;
  final bool isLoadingMore;
  final String? loadMoreError;

  bool get isEmpty => items.isEmpty;
  bool get isNotEmpty => items.isNotEmpty;
  int get loadedCount => items.length;
  int get totalCount => meta.total >= items.length ? meta.total : items.length;
  bool get hasMore => meta.hasMore;
  int get nextPage => meta.page + 1;

  PaginatedListState<T> withFirstPage(
    PaginatedResponse<T> response, {
    String? Function(T item)? idOf,
  }) {
    final merged = _mergeUnique<T>(const [], response.items, idOf: idOf);
    return PaginatedListState<T>(
      items: merged,
      meta: response.meta,
      isLoadingMore: false,
      loadMoreError: null,
    );
  }

  PaginatedListState<T> startingLoadMore() {
    return PaginatedListState<T>(
      items: items,
      meta: meta,
      isLoadingMore: true,
      loadMoreError: null,
    );
  }

  PaginatedListState<T> withAppendedPage(
    PaginatedResponse<T> response, {
    String? Function(T item)? idOf,
  }) {
    final merged = _mergeUnique<T>(items, response.items, idOf: idOf);
    return PaginatedListState<T>(
      items: merged,
      meta: response.meta,
      isLoadingMore: false,
      loadMoreError: null,
    );
  }

  PaginatedListState<T> withLoadMoreError(String message) {
    return PaginatedListState<T>(
      items: items,
      meta: meta,
      isLoadingMore: false,
      loadMoreError: message,
    );
  }

  PaginatedListState<T> mapItems(T Function(T item) transform) {
    return PaginatedListState<T>(
      items: items.map(transform).toList(growable: false),
      meta: meta,
      isLoadingMore: isLoadingMore,
      loadMoreError: loadMoreError,
    );
  }
}

List<T> _mergeUnique<T>(
  List<T> existing,
  List<T> incoming, {
  String? Function(T item)? idOf,
}) {
  final extractor = idOf ?? defaultRecordId;
  final seen = <String>{};
  final merged = <T>[];
  for (final item in existing) {
    final id = extractor(item);
    if (id != null && id.isNotEmpty) {
      seen.add(id);
    }
    merged.add(item);
  }
  for (final item in incoming) {
    final id = extractor(item);
    if (id != null && id.isNotEmpty) {
      if (!seen.add(id)) continue;
    }
    merged.add(item);
  }
  return List<T>.unmodifiable(merged);
}

double _contrastRatio(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final lighter = la > lb ? la : lb;
  final darker = la > lb ? lb : la;
  return (lighter + 0.05) / (darker + 0.05);
}

/// Shared load-more footer for paginated resident and guardian list screens.
///
/// Renders a centered monospace record count (`Showing X of Y`) and, depending
/// on state, a pill-shaped `Load more` action, an inline loading indicator,
/// an inline error message with `Retry`, or a calm completion note.
class PaginationFooter extends StatelessWidget {
  const PaginationFooter({
    super.key,
    required this.loadedCount,
    required this.totalCount,
    required this.hasMore,
    required this.isLoadingMore,
    required this.onLoadMore,
    this.error,
  });

  final int loadedCount;
  final int totalCount;
  final bool hasMore;
  final bool isLoadingMore;
  final String? error;
  final VoidCallback onLoadMore;

  @override
  Widget build(BuildContext context) {
    if (loadedCount <= 0) return const SizedBox.shrink();

    final tokens = AppTheme.tokensOf(context);
    final effectiveTotal = totalCount >= loadedCount ? totalCount : loadedCount;
    final buttonForeground =
        _contrastRatio(tokens.accent, tokens.bg) >= 4.5
            ? tokens.accent
            : tokens.text;
    final buttonBorder =
        _contrastRatio(tokens.accent, tokens.bg) >= 3.0
            ? tokens.accent
            : tokens.border;

    final buttonStyle = OutlinedButton.styleFrom(
      foregroundColor: buttonForeground,
      side: BorderSide(color: buttonBorder, width: tokens.borderWidth),
      shape: const StadiumBorder(),
      minimumSize: const Size(136, 44),
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
      textStyle: Theme.of(context).textTheme.titleSmall?.copyWith(
            fontWeight: FontWeight.w600,
          ),
    );

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Text(
            'Showing $loadedCount of $effectiveTotal',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  fontFamily: 'monospace',
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  letterSpacing: 0.4,
                  color: tokens.muted,
                ),
          ),
          if (isLoadingMore) ...[
            const SizedBox(height: 16),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: buttonForeground,
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Loading more',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: tokens.muted,
                      ),
                ),
              ],
            ),
          ] else if (error != null && error!.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              error!,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AppTheme.dangerTextFor(context),
                    fontWeight: FontWeight.w600,
                  ),
            ),
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: onLoadMore,
              style: buttonStyle,
              child: const Text('Retry'),
            ),
          ] else if (hasMore) ...[
            const SizedBox(height: 16),
            OutlinedButton(
              onPressed: onLoadMore,
              style: buttonStyle,
              child: const Text('Load more'),
            ),
          ] else ...[
            const SizedBox(height: 8),
            Text(
              'All records shown',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: tokens.muted,
                  ),
            ),
          ],
        ],
      ),
    );
  }
}

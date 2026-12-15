int? _asInt(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim());
  return null;
}

/// Server pagination metadata parsed from the top-level `meta` envelope.
///
/// Route-specific keys outside `total`, `page`, `limit`, and `totalPages`
/// (such as `sharingLevel` or `message` on `GET /guardians/me/ward/leaves`)
/// are preserved in [extra].
class PaginationMeta {
  const PaginationMeta({
    required this.total,
    required this.page,
    required this.limit,
    required this.totalPages,
    this.extra = const {},
  });

  const PaginationMeta.empty({
    this.page = 1,
    this.limit = 20,
    this.extra = const {},
  })  : total = 0,
        totalPages = 0;

  factory PaginationMeta.singlePage(
    int count, {
    int page = 1,
    int? limit,
    Map<String, dynamic> extra = const {},
  }) {
    final safeCount = count < 0 ? 0 : count;
    final safePage = page < 1 ? 1 : page;
    final safeLimit =
        limit != null && limit > 0 ? limit : (safeCount > 0 ? safeCount : 20);
    return PaginationMeta(
      total: safeCount,
      page: safePage,
      limit: safeLimit,
      totalPages: safeCount > 0 ? safePage : 0,
      extra: extra.isEmpty ? const {} : Map<String, dynamic>.unmodifiable(extra),
    );
  }

  factory PaginationMeta.fromJson(
    Map<String, dynamic> json, {
    int fallbackCount = 0,
    int fallbackPage = 1,
    int fallbackLimit = 20,
  }) {
    final safeFallbackCount = fallbackCount < 0 ? 0 : fallbackCount;
    final safeFallbackPage = fallbackPage < 1 ? 1 : fallbackPage;
    final safeFallbackLimit = fallbackLimit > 0 ? fallbackLimit : 20;

    final total = (_asInt(json['total']) ?? safeFallbackCount).clamp(0, 1 << 30);
    final page = (_asInt(json['page']) ?? safeFallbackPage).clamp(1, 1 << 30);
    final limit =
        (_asInt(json['limit']) ?? safeFallbackLimit).clamp(1, 1 << 30);
    final parsedTotalPages = _asInt(json['totalPages']);
    final totalPages = parsedTotalPages != null
        ? parsedTotalPages.clamp(0, 1 << 30)
        : (total == 0 ? 0 : (total / limit).ceil());

    final extraEntries = <String, dynamic>{};
    for (final entry in json.entries) {
      if (entry.key == 'total' ||
          entry.key == 'page' ||
          entry.key == 'limit' ||
          entry.key == 'totalPages') {
        continue;
      }
      extraEntries[entry.key] = entry.value;
    }

    return PaginationMeta(
      total: total,
      page: page,
      limit: limit,
      totalPages: totalPages,
      extra: extraEntries.isEmpty
          ? const {}
          : Map<String, dynamic>.unmodifiable(extraEntries),
    );
  }

  final int total;
  final int page;
  final int limit;
  final int totalPages;
  final Map<String, dynamic> extra;

  bool get hasMore => page < totalPages;
}

/// Paginated API response preserving both the parsed items and [PaginationMeta].
class PaginatedResponse<T> {
  const PaginatedResponse({
    required this.items,
    required this.meta,
  });

  const PaginatedResponse.empty({
    PaginationMeta? meta,
  })  : items = const [],
        meta = meta ?? const PaginationMeta.empty();

  factory PaginatedResponse.singlePage(
    List<T> items, {
    int page = 1,
    int? limit,
    Map<String, dynamic> extra = const {},
  }) {
    final copy = List<T>.unmodifiable(items);
    return PaginatedResponse<T>(
      items: copy,
      meta: PaginationMeta.singlePage(
        copy.length,
        page: page,
        limit: limit,
        extra: extra,
      ),
    );
  }

  final List<T> items;
  final PaginationMeta meta;

  bool get hasMore => meta.hasMore;
  int get total => meta.total;
  int get page => meta.page;
  int get limit => meta.limit;
  int get totalPages => meta.totalPages;

  PaginatedResponse<R> mapItems<R>(R Function(T item) transform) {
    return PaginatedResponse<R>(
      items: items.map(transform).toList(growable: false),
      meta: meta,
    );
  }
}

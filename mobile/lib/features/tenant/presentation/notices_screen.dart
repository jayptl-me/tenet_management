import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/notice_detail_dialog.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';

class TenantNoticesScreen extends ConsumerStatefulWidget {
  const TenantNoticesScreen({super.key});

  @override
  ConsumerState<TenantNoticesScreen> createState() =>
      _TenantNoticesScreenState();
}

class _TenantNoticesScreenState extends ConsumerState<TenantNoticesScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  PaginatedListState<Map<String, dynamic>> _pageState =
      const PaginatedListState.initial();
  int _loadGeneration = 0;

  List<Map<String, dynamic>> get _rows => _pageState.items;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final generation = ++_loadGeneration;
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final response = await ref.read(tenantRepositoryProvider).notices(page: 1);
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withFirstPage(response);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
        _error = e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  Future<void> _loadMore() async {
    if (_loading || _pageState.isLoadingMore || !_pageState.hasMore) return;
    final generation = _loadGeneration;
    final nextPage = _pageState.nextPage;
    setState(() {
      _pageState = _pageState.startingLoadMore();
    });
    try {
      final response =
          await ref.read(tenantRepositoryProvider).notices(page: nextPage);
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withAppendedPage(response);
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withLoadMoreError(e.message);
      });
    } catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      setState(() {
        _pageState = _pageState.withLoadMoreError(userErrorMessage(e));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Notices'),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 80)
            : _featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(
                        message:
                            'Notice board is not enabled. Contact your PG manager.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      if (_rows.isEmpty && _error == null)
                        EmptyState(
                          message: 'No notices',
                          hint: 'The manager has not posted a notice yet. '
                              'Nothing to do here.',
                          actionLabel: 'Back to the feed',
                          onAction: () => context.go('/tenant'),
                        )
                      else
                        ..._rows.map(
                          (n) {
                            final created = DateTime.tryParse(
                              n['createdAt']?.toString() ?? '',
                            );
                            final posted =
                                created == null ? null : formatDate(created);
                            final isOlder = created != null &&
                                DateTime.now().difference(created).inDays > 30;
                            final body = n['content']?.toString() ??
                                n['body']?.toString() ??
                                '';
                            return ListCard(
                              title: n['title']?.toString() ?? 'Notice',
                              subtitleWidget: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (posted != null)
                                    Text(
                                      isOlder
                                          ? 'Posted $posted · older notice'
                                          : 'Posted $posted',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                        color: AppTheme.mutedFor(context),
                                      ),
                                    ),
                                  if (body.isNotEmpty)
                                    Text(
                                      body,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                ],
                              ),
                              trailing: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (n['pinned'] == true)
                                    const Padding(
                                      padding: EdgeInsets.only(right: 4),
                                      child: StatusChip(label: 'Pinned'),
                                    ),
                                  const Icon(Icons.chevron_right, size: 20),
                                ],
                              ),
                              onTap: () => showNoticeDetailDialog(context, n),
                            );
                          },
                        ),
                      if (_rows.isNotEmpty)
                        PaginationFooter(
                          loadedCount: _pageState.loadedCount,
                          totalCount: _pageState.totalCount,
                          hasMore: _pageState.hasMore,
                          isLoadingMore: _pageState.isLoadingMore,
                          error: _pageState.loadMoreError,
                          onLoadMore: _loadMore,
                        ),
                    ],
                  ),
      ),
    );
  }
}

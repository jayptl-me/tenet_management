import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../shared/widgets/notice_detail_dialog.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'guardian_sign_out.dart';
import 'ward_screen.dart';
import '../../../core/utils/user_error_message.dart';

class GuardianNoticesScreen extends ConsumerStatefulWidget {
  const GuardianNoticesScreen({super.key});

  @override
  ConsumerState<GuardianNoticesScreen> createState() =>
      _GuardianNoticesScreenState();
}

class _GuardianNoticesScreenState extends ConsumerState<GuardianNoticesScreen> {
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
      final response =
          await ref.read(guardianRepositoryProvider).notices(page: 1);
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
          await ref.read(guardianRepositoryProvider).notices(page: nextPage);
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
        title: const Text('Notices'),
        actions: [
          IconButton(
            onPressed: _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => confirmGuardianSignOut(context, ref),
          ),
        ],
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
                            'Notices or guardian portal is not enabled. Contact the PG manager.',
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
                        const EmptyState(
                          message: 'No notices for your ward',
                          hint: 'Nothing has been posted for your ward yet. '
                              'No action needed.',
                        )
                      else
                        ..._rows.map(
                          (n) => ListCard(
                            title: n['title']?.toString() ?? 'Notice',
                            subtitle: n['content']?.toString() ??
                                n['body']?.toString(),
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
                          ),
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

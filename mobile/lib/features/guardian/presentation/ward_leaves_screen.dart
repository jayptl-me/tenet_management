import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/utils/user_error_message.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'ward_screen.dart';

class GuardianLeavesScreen extends ConsumerStatefulWidget {
  const GuardianLeavesScreen({super.key});

  @override
  ConsumerState<GuardianLeavesScreen> createState() =>
      _GuardianLeavesScreenState();
}

class _GuardianLeavesScreenState extends ConsumerState<GuardianLeavesScreen> {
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
          await ref.read(guardianRepositoryProvider).wardLeaves(page: 1);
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
          await ref.read(guardianRepositoryProvider).wardLeaves(page: nextPage);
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
        title: const Text('Ward leaves'),
        actions: [
          IconButton(onPressed: _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 76)
            : _featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!, onRetry: _load),
                        const SizedBox(height: 12),
                      ],
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Text(
                            'Leave visibility is age-aware. Minor ward leave details are visible to the linked guardian. Adult residents control what their guardian can see, and private admin notes are never shown here.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_rows.isEmpty && _error == null)
                        const EmptyState(
                          message:
                              'No shared leave applications. Adult residents can choose whether leave details are visible here.',
                        )
                      else
                        ..._rows.map(
                          (leave) => ListCard(
                            title:
                                '${formatDate(leave['fromDate'])} – ${formatDate(leave['toDate'])}',
                            subtitle: leave['reason']?.toString().isNotEmpty == true
                                ? leave['reason'].toString()
                                : 'Dates and status shared by resident',
                            trailing: StatusChip(
                              label: humanStatusLabel(
                                leave['status']?.toString() ?? 'pending',
                              ),
                            ),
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

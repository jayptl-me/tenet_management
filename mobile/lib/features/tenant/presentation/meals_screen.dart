import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/pagination_footer.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantMealsScreen extends ConsumerStatefulWidget {
  const TenantMealsScreen({super.key, this.initialDayOffset});

  final int? initialDayOffset;

  @override
  ConsumerState<TenantMealsScreen> createState() => _TenantMealsScreenState();
}

class _TenantMealsScreenState extends ConsumerState<TenantMealsScreen> {
  Map<String, dynamic>? _menu;
  List<Map<String, dynamic>> _weeklyMenus = [];
  int _selectedDayOffset = 0; // 0 = Today, 1 = Tomorrow, ..., 6
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  bool _submittingFeedback = false;
  String? _feedbackError;
  String _mealType = 'lunch';
  int _rating = 4;
  final _comment = TextEditingController();
  final Set<String> _selectedCategories = {'taste'};
  PaginatedListState<Map<String, dynamic>> _feedbackPageState =
      const PaginatedListState.initial();
  int _feedbackGeneration = 0;

  List<Map<String, dynamic>> get _feedbackHistory => _feedbackPageState.items;

  @override
  void initState() {
    super.initState();
    final initialDay = widget.initialDayOffset;
    if (initialDay != null && initialDay >= 0 && initialDay <= 6) {
      _selectedDayOffset = initialDay;
    }
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  DateTime get _selectedDate =>
      DateTime.now().add(Duration(days: _selectedDayOffset));

  String get _selectedDateStr => DateFormat('yyyy-MM-dd').format(_selectedDate);

  Map<String, dynamic>? get _activeMenu {
    if (_selectedDayOffset == 0 && _menu != null) {
      return _menu;
    }
    final match = _weeklyMenus.firstWhere(
      (m) => m['date']?.toString().startsWith(_selectedDateStr) == true,
      orElse: () => const {},
    );
    if (match.isNotEmpty) return match;
    return _selectedDayOffset == 0 ? _menu : null;
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final repo = ref.read(tenantRepositoryProvider);
      Map<String, dynamic>? today;
      var weekly = <Map<String, dynamic>>[];
      Object? firstError;
      await Future.wait([
        repo.todayMenu().then((value) {
          today = value;
        }).catchError((error) {
          firstError ??= error;
        }),
        repo.weeklyMenus().then((value) {
          weekly = value;
        }).catchError((error) {
          firstError ??= error;
        }),
      ]);
      if (!mounted) return;
      final loadError = firstError;
      setState(() {
        _menu = today;
        _weeklyMenus = weekly;
        _error = loadError == null ? null : userErrorMessage(loadError);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
    _loadFeedbackHistory();
  }

  String _mealLabel(String mealType) {
    if (mealType.isEmpty) return mealType;
    return mealType[0].toUpperCase() + mealType.substring(1);
  }

  IconData _mealIcon(String slot) {
    switch (slot.toLowerCase()) {
      case 'breakfast':
        return Icons.free_breakfast_outlined;
      case 'lunch':
        return Icons.lunch_dining_outlined;
      case 'snacks':
        return Icons.cookie_outlined;
      case 'dinner':
        return Icons.dinner_dining_outlined;
      default:
        return Icons.restaurant_outlined;
    }
  }

  Future<void> _loadFeedbackHistory() async {
    final generation = ++_feedbackGeneration;
    try {
      final response =
          await ref.read(tenantRepositoryProvider).myMealFeedback(page: 1);
      if (!mounted || generation != _feedbackGeneration) return;
      setState(() {
        _feedbackPageState = _feedbackPageState.withFirstPage(response);
        _feedbackError = null;
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _feedbackGeneration) return;
      if (e.isFeatureDisabled) {
        setState(() => _featureDisabled = true);
      } else {
        setState(() => _feedbackError = userErrorMessage(e));
      }
    } catch (e) {
      if (mounted && generation == _feedbackGeneration) {
        setState(() => _feedbackError = userErrorMessage(e));
      }
    }
  }

  Future<void> _loadMoreFeedback() async {
    if (_feedbackPageState.isLoadingMore || !_feedbackPageState.hasMore) {
      return;
    }
    final generation = _feedbackGeneration;
    final nextPage = _feedbackPageState.nextPage;
    setState(() {
      _feedbackPageState = _feedbackPageState.startingLoadMore();
    });
    try {
      final response = await ref
          .read(tenantRepositoryProvider)
          .myMealFeedback(page: nextPage);
      if (!mounted || generation != _feedbackGeneration) return;
      setState(() {
        _feedbackPageState = _feedbackPageState.withAppendedPage(response);
      });
    } on ApiException catch (e) {
      if (!mounted || generation != _feedbackGeneration) return;
      setState(() {
        _feedbackPageState = _feedbackPageState.withLoadMoreError(e.message);
      });
    } catch (e) {
      if (!mounted || generation != _feedbackGeneration) return;
      setState(() {
        _feedbackPageState =
            _feedbackPageState.withLoadMoreError(userErrorMessage(e));
      });
    }
  }

  Future<void> _submitFeedback() async {
    final date = DateFormat('yyyy-MM-dd').format(DateTime.now());
    setState(() => _submittingFeedback = true);
    try {
      await ref.read(tenantRepositoryProvider).submitMealFeedback(
            date: date,
            mealType: _mealType,
            rating: _rating,
            comment: _comment.text.trim().isEmpty ? null : _comment.text.trim(),
            categories: _selectedCategories.toList(),
          );
      if (!mounted) return;
      Toast.show(context, 'Feedback submitted', type: ToastType.success);
      _comment.clear();
      _loadFeedbackHistory();
    } on ApiException catch (e) {
      if (e.isFeatureDisabled) {
        setState(() => _featureDisabled = true);
      } else {
        setState(() => _error = e.message);
      }
    } catch (e) {
      setState(() => _error = userErrorMessage(e));
    } finally {
      if (mounted) setState(() => _submittingFeedback = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final activeMenu = _activeMenu;
    final meals = activeMenu?['meals'] as Map?;
    final features = ref.watch(appFeaturesProvider).valueOrNull;
    final feedbackEnabled = features?.messFeedbackEnabled ?? true;

    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Meals & Weekly Menu'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: _load,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null) ...[
              ErrorBanner(message: _error!, onRetry: _load),
              const SizedBox(height: 12),
            ],
            // 7-day date selector bar
            SizedBox(
              height: 48,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: 7,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, i) {
                  final d = DateTime.now().add(Duration(days: i));
                  final isSelected = _selectedDayOffset == i;
                  final isToday = i == 0;
                  final dayName = isToday ? 'Today' : DateFormat('E').format(d);
                  final dayNumber = DateFormat('d').format(d);
                  final fg = isSelected
                      ? Colors.white
                      : Theme.of(context).colorScheme.onSurface;
                  return Material(
                    color: isSelected
                        ? AppTheme.brand
                        : Theme.of(context).colorScheme.surface,
                    borderRadius: BorderRadius.circular(12),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () {
                        setState(() => _selectedDayOffset = i);
                        context.go(
                            i == 0 ? '/tenant/meals' : '/tenant/meals?day=$i');
                      },
                      child: Container(
                        width: 64,
                        height: 48,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: isSelected
                                ? AppTheme.brand
                                : Theme.of(context).colorScheme.outlineVariant,
                          ),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              dayName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: fg,
                                fontSize: 12,
                                fontWeight: isSelected
                                    ? FontWeight.w800
                                    : FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              dayNumber,
                              maxLines: 1,
                              style: TextStyle(
                                color: isSelected
                                    ? Colors.white.withValues(alpha: 0.86)
                                    : Theme.of(context)
                                        .colorScheme
                                        .onSurfaceVariant,
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _selectedDayOffset == 0
                          ? "Today's Menu"
                          : DateFormat('EEEE, d MMMM').format(_selectedDate),
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      _selectedDayOffset == 0
                          ? DateFormat('EEEE, d MMMM yyyy')
                              .format(DateTime.now())
                          : 'Menu for this day',
                      style: TextStyle(
                        color: AppTheme.mutedFor(context),
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (_loading)
              const SkeletonList(cardCount: 3, height: 95)
            else if (meals == null && _error == null)
              EmptyState(
                message: _selectedDayOffset == 0
                    ? 'No menu published for today'
                    : 'No menu published for ${DateFormat('EEEE, d MMM').format(_selectedDate)}',
                hint: 'The kitchen publishes the menu for each day. '
                    'Nothing to do here.',
                icon: Icons.restaurant_menu_outlined,
              )
            else if (meals != null)
              ...['breakfast', 'lunch', 'snacks', 'dinner'].map((slot) {
                final slotData = meals[slot];
                // API shape: meals.<slot> is a List of {name, description?, category?}.
                final List<String> itemsList = slotData is List
                    ? slotData
                        .map((e) => e is Map
                            ? (e['name']?.toString() ?? '')
                            : e.toString())
                        .where((e) => e.trim().isNotEmpty)
                        .toList()
                    : <String>[];

                return Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .colorScheme
                                    .primary
                                    .withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Icon(
                                _mealIcon(slot),
                                size: 20,
                                color: Theme.of(context).colorScheme.primary,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                _mealLabel(slot),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 16,
                                ),
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: 10),
                        if (itemsList.isEmpty)
                          Text(
                            'Menu items to be announced',
                            style: TextStyle(
                              color: AppTheme.mutedFor(context),
                              fontSize: 13,
                              fontStyle: FontStyle.italic,
                            ),
                          )
                        else
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: itemsList.map((item) {
                              return Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(
                                  color: Theme.of(context)
                                      .colorScheme
                                      .surfaceContainerHighest
                                      .withValues(alpha: 0.4),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  item,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                      ],
                    ),
                  ),
                );
              }),
            const SizedBox(height: 16),
            if (_selectedDayOffset == 0) ...[
              if (_featureDisabled || !feedbackEnabled)
                const FeatureDisabledWidget(
                  message:
                      'Meal feedback is not enabled. Menus remain available when the mess service is enabled.',
                )
              else ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Text(
                          'Submit today\'s feedback',
                          style: TextStyle(
                              fontWeight: FontWeight.w800, fontSize: 16),
                        ),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String>(
                          initialValue: _mealType,
                          decoration: const InputDecoration(labelText: 'Meal'),
                          items:
                              const ['breakfast', 'lunch', 'snacks', 'dinner']
                                  .map(
                                    (m) => DropdownMenuItem(
                                      value: m,
                                      child: Text(
                                        m[0].toUpperCase() + m.substring(1),
                                      ),
                                    ),
                                  )
                                  .toList(),
                          onChanged: (v) =>
                              setState(() => _mealType = v ?? 'lunch'),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Categories',
                          style: TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            'taste',
                            'variety',
                            'quantity',
                            'cleanliness',
                            'service'
                          ].map((cat) {
                            return FilterChip(
                              label:
                                  Text(cat[0].toUpperCase() + cat.substring(1)),
                              selected: _selectedCategories.contains(cat),
                              onSelected: (selected) {
                                setState(() {
                                  if (selected) {
                                    _selectedCategories.add(cat);
                                  } else if (_selectedCategories.length > 1) {
                                    _selectedCategories.remove(cat);
                                  }
                                });
                              },
                            );
                          }).toList(),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Rating:',
                                style: TextStyle(fontWeight: FontWeight.w600)),
                            Text('$_rating / 5 stars',
                                style: const TextStyle(
                                    fontWeight: FontWeight.w800)),
                          ],
                        ),
                        Slider(
                          value: _rating.toDouble(),
                          min: 1,
                          max: 5,
                          divisions: 4,
                          label: '$_rating',
                          onChanged: (v) => setState(() => _rating = v.round()),
                        ),
                        TextField(
                          controller: _comment,
                          decoration: const InputDecoration(
                            labelText: 'Comment (optional)',
                            hintText:
                                'Share any details about quality or taste...',
                          ),
                        ),
                        const SizedBox(height: 14),
                        FilledButton(
                          onPressed:
                              _submittingFeedback ? null : _submitFeedback,
                          child: _submittingFeedback
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Text('Submit feedback'),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                if (_feedbackError != null) ...[
                  ErrorBanner(
                    message: _feedbackError!,
                    onRetry: _loadFeedbackHistory,
                  ),
                  const SizedBox(height: 8),
                ],
                Text(
                  'My feedback history',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                if (_feedbackHistory.isEmpty)
                  const EmptyState(
                    message: 'No feedback submitted yet',
                    hint: 'Rate the meal above to send feedback to the '
                        'kitchen.',
                  )
                else
                  ..._feedbackHistory.map((f) {
                    final mealType = f['mealType']?.toString() ?? '--';
                    final mealTitle =
                        mealType == '--' ? mealType : _mealLabel(mealType);
                    return ListCard(
                      title: '${formatDate(f['date'])} · $mealTitle',
                      subtitle:
                          'Rating: ${f['rating']}/5${f['comment'] != null && f['comment'].toString().isNotEmpty ? ' - ${f['comment']}' : ''}',
                    );
                  }),
                if (_feedbackHistory.isNotEmpty)
                  PaginationFooter(
                    loadedCount: _feedbackPageState.loadedCount,
                    totalCount: _feedbackPageState.totalCount,
                    hasMore: _feedbackPageState.hasMore,
                    isLoadingMore: _feedbackPageState.isLoadingMore,
                    error: _feedbackPageState.loadMoreError,
                    onLoadMore: _loadMoreFeedback,
                  ),
              ],
            ] else ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      Icon(Icons.schedule,
                          color: AppTheme.mutedFor(context), size: 20),
                      SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          'Feedback opens on ${DateFormat('EEEE').format(_selectedDate)}. Switch back to "Today" to rate today\'s meals.',
                          style: TextStyle(
                            fontSize: 13,
                            color: AppTheme.mutedFor(context),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

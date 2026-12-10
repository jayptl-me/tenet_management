import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../providers/visitor_providers.dart';

export '../data/visitor_repository.dart' show visitorRepositoryProvider;

class VisitorHomeScreen extends ConsumerWidget {
  const VisitorHomeScreen({super.key});

  String _name(Map<String, dynamic> v) {
    return v['visitorName']?.toString() ??
        v['name']?.toString() ??
        'Visitor';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final visitorsAsync = ref.watch(myVisitorsProvider);
    final rows = visitorsAsync.valueOrNull ?? const <Map<String, dynamic>>[];
    final initialLoading = visitorsAsync.isLoading && !visitorsAsync.hasValue;
    final err = visitorsAsync.error;
    final featureDisabled = err is ApiException && err.isFeatureDisabled;
    final errorMsg = err == null || featureDisabled
        ? null
        : (err is ApiException
            ? err.message
            : err.toString().replaceFirst('Exception: ', ''));

    Future<void> onRefresh() =>
        ref.read(myVisitorsProvider.notifier).refresh();

    if (featureDisabled && !initialLoading) {
      return RefreshIndicator(
        onRefresh: onRefresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: const [
            SizedBox(height: 80),
            FeatureDisabledWidget(
              message:
                  'Visitor management is not enabled. Contact your PG manager.',
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'My visitors',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          const Text(
            'Pre-register guests and track arrival / departure.',
            style: TextStyle(color: AppTheme.muted, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 12),
          if (errorMsg != null) ErrorBanner(message: errorMsg),
          if (initialLoading)
            const SkeletonList(cardCount: 4, height: 72)
          else if (rows.isEmpty)
            const EmptyState(message: 'No visitors yet. Register one from the next tab.')
          else
            ...rows.map((v) {
              final id = v['_id']?.toString() ?? '';
              return ListCard(
                title: _name(v),
                subtitle: v['purpose']?.toString() ?? v['visitorPhone']?.toString(),
                trailing: StatusChip(label: v['status']?.toString() ?? '--'),
                onTap: id.isEmpty
                    ? null
                    : () => context.go('/visitor/status?id=$id'),
              );
            }),
        ],
      ),
    );
  }
}

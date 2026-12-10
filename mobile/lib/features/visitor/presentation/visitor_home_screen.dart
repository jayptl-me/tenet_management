import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/visitor_repository.dart';
import '../models/models.dart';

class VisitorHomeScreen extends ConsumerStatefulWidget {
  const VisitorHomeScreen({super.key});

  @override
  ConsumerState<VisitorHomeScreen> createState() => _VisitorHomeScreenState();
}

class _VisitorHomeScreenState extends ConsumerState<VisitorHomeScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Visitor> _rows = [];

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });
    try {
      final rows = await ref.read(visitorRepositoryProvider).myVisitors();
      if (!mounted) return;
      setState(() {
        _rows = rows;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _featureDisabled = e.isFeatureDisabled;
        _error = e.message;
        _loading = false;
      });
    } on Exception catch (e) {
      if (!mounted) return;
      setState(() {
        _error = formatApiError(e);
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_featureDisabled && !_loading) {
      return RefreshIndicator(
        onRefresh: _load,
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
      onRefresh: _load,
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
          if (_error != null) ErrorBanner(message: _error!),
          if (_loading)
            const SkeletonList(cardCount: 4, height: 72)
          else if (_rows.isEmpty)
            const EmptyState(message: 'No visitors yet. Register one from the next tab.')
          else
            ..._rows.map((v) {
              final id = v.id;
              return ListCard(
                title: v.displayName,
                subtitle: v.purpose ?? v.visitorPhone,
                trailing: StatusChip(label: v.status.isEmpty ? '--' : v.status),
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

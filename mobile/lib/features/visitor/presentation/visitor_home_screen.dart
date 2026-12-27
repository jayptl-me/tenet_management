import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/visitor_repository.dart';
import '../../../core/utils/user_error_message.dart';

final visitorRepositoryProvider = Provider(
  (ref) => VisitorRepository(ref.watch(apiClientProvider)),
);

class VisitorHomeScreen extends ConsumerStatefulWidget {
  const VisitorHomeScreen({super.key});

  @override
  ConsumerState<VisitorHomeScreen> createState() => _VisitorHomeScreenState();
}

class _VisitorHomeScreenState extends ConsumerState<VisitorHomeScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Map<String, dynamic>> _rows = [];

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
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = userErrorMessage(e);
        _loading = false;
      });
    }
  }

  String _name(Map<String, dynamic> v) {
    return v['visitorName']?.toString() ?? v['name']?.toString() ?? 'Visitor';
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
            style: Theme.of(context)
                .textTheme
                .titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Text(
            'Pre-register guests. The front desk verifies arrival and departure.',
            style: TextStyle(
              color: AppTheme.tokensOf(context).muted,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 12),
          if (_error != null) ErrorBanner(message: _error!, onRetry: _load),
          if (_loading)
            const SkeletonList(cardCount: 4, height: 72)
          else if (_rows.isEmpty && _error == null)
            EmptyState(
              message: 'No visitors yet',
              hint:
                  'Tap Register to add your first visitor so the gate knows they are coming.',
              icon: Icons.people_outline,
              actionLabel: 'Register a visitor',
              onAction: () => context.go('/visitor/register'),
            )
          else
            ..._rows.map((v) {
              final id = v['_id']?.toString() ?? '';
              return ListCard(
                title: _name(v),
                subtitle:
                    v['purpose']?.toString() ?? v['visitorPhone']?.toString(),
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

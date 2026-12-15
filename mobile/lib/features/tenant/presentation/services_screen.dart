import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../providers/tenant_context_provider.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';

class TenantServicesScreen extends ConsumerStatefulWidget {
  const TenantServicesScreen({super.key});

  @override
  ConsumerState<TenantServicesScreen> createState() =>
      _TenantServicesScreenState();
}

class _TenantServicesScreenState extends ConsumerState<TenantServicesScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _services = [];

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load({bool forceRefresh = false}) async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final repo = ref.read(tenantRepositoryProvider);
      final contextNotifier = ref.read(tenantContextProvider.notifier);
      final hadCachedFloor =
          !forceRefresh && ref.read(tenantContextProvider).hasFloor;
      var ctx = await contextNotifier.resolve(
        forceRefresh: forceRefresh,
        requireFloor: true,
      );

      if (!mounted) return;

      var floorId = ctx.floorId;
      if (floorId == null || floorId.isEmpty) {
        setState(() {
          _error = 'Floor information not found. Contact the PG manager.';
          _loading = false;
        });
        return;
      }

      List<Map<String, dynamic>> services;
      try {
        services = await repo.floorServices(floorId);
      } on ApiException catch (e) {
        if (hadCachedFloor && (e.statusCode == 403 || e.statusCode == 404)) {
          contextNotifier.clear();
          ctx = await contextNotifier.resolve(
            forceRefresh: true,
            requireFloor: true,
          );
          if (!mounted) return;
          floorId = ctx.floorId;
          if (floorId == null || floorId.isEmpty) {
            setState(() {
              _error = 'Floor information not found. Contact the PG manager.';
              _loading = false;
            });
            return;
          }
          services = await repo.floorServices(floorId);
        } else {
          rethrow;
        }
      }
      if (!mounted) return;

      setState(() {
        _services = services;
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

  Color _statusColor(BuildContext context, String status) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    switch (status) {
      case 'operational':
        return AppTheme.success;
      case 'degraded':
        return dark ? AppTheme.warningDark : AppTheme.warningText;
      case 'down':
        return AppTheme.danger;
      default:
        return AppTheme.mutedFor(context);
    }
  }

  IconData _serviceIcon(String serviceType) {
    final lower = serviceType.toLowerCase();
    if (lower.contains('wifi') || lower.contains('internet')) {
      return Icons.wifi;
    }
    if (lower.contains('lift') || lower.contains('elevator')) {
      return Icons.elevator;
    }
    if (lower.contains('geyser')) {
      return Icons.hot_tub_outlined;
    }
    if (lower.contains('water')) {
      return Icons.water_drop_outlined;
    }
    if (lower.contains('washing') || lower.contains('laundry')) {
      return Icons.local_laundry_service_outlined;
    }
    if (lower.contains('fridge') || lower.contains('refrigerator')) {
      return Icons.kitchen_outlined;
    }
    if (lower.contains('power') ||
        lower.contains('generator') ||
        lower.contains('electricity')) {
      return Icons.bolt;
    }
    if (lower.contains('clean') || lower.contains('housekeeping')) {
      return Icons.cleaning_services_outlined;
    }
    return Icons.build_outlined;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('Services'),
        actions: [
          IconButton(
            onPressed: () => _load(forceRefresh: true),
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => _load(forceRefresh: true),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'What is working on your floor',
              style: Theme.of(context)
                  .textTheme
                  .titleLarge
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            SizedBox(height: 6),
            Text(
              'Report it here if one of these stops working.',
              style: TextStyle(
                color: AppTheme.mutedFor(context),
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 16),
            if (_error != null) ...[
              ErrorBanner(message: _error!, onRetry: _load),
              const SizedBox(height: 12),
            ],
            if (_loading)
              const SkeletonList(cardCount: 4, height: 80)
            else if (_services.isEmpty && _error == null)
              const EmptyState(
                message: 'No service statuses recorded for your floor.',
                hint: 'Your manager records the status of each service. '
                    'Nothing to do here.',
              )
            else
              ..._services.map((svc) {
                final status = svc['status']?.toString() ?? 'operational';
                final serviceType = svc['serviceType']?.toString() ?? 'Service';
                final label = serviceType.replaceAll('_', ' ');
                final note = svc['note']?.toString();
                final complaints = (svc['openComplaintCount'] as num?) ?? 0;
                final color = _statusColor(context, status);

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
                              width: 42,
                              height: 42,
                              decoration: BoxDecoration(
                                color: color.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Icon(
                                _serviceIcon(serviceType),
                                color: color,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    label[0].toUpperCase() + label.substring(1),
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 16,
                                    ),
                                  ),
                                  if (svc['lastUpdatedAt'] != null)
                                    Text(
                                      'Updated: ${formatDate(svc['lastUpdatedAt'])}',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            StatusChip(label: status),
                          ],
                        ),
                        if (note != null && note.trim().isNotEmpty) ...[
                          const SizedBox(height: 10),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: Theme.of(context)
                                  .colorScheme
                                  .surfaceContainerHighest
                                  .withValues(alpha: 0.5),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              note,
                              style: const TextStyle(fontSize: 13, height: 1.3),
                            ),
                          ),
                        ],
                        if (complaints > 0) ...[
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Icon(
                                Icons.warning_amber_rounded,
                                size: 14,
                                color: Theme.of(context).brightness ==
                                        Brightness.dark
                                    ? AppTheme.warningDark
                                    : AppTheme.warningText,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                '$complaints open complaint${complaints > 1 ? 's' : ''} on your floor',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Theme.of(context).brightness ==
                                          Brightness.dark
                                      ? AppTheme.warningDark
                                      : AppTheme.warningText,
                                ),
                              ),
                            ],
                          ),
                        ],
                        const SizedBox(height: 10),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            if (complaints > 0)
                              TextButton.icon(
                                onPressed: () =>
                                    context.push('/tenant/complaints'),
                                icon: const Icon(Icons.list_alt, size: 16),
                                label: const Text('Complaints'),
                              ),
                            TextButton.icon(
                              onPressed: () {
                                final svcType =
                                    svc['serviceType']?.toString() ?? '';
                                final serverCategories =
                                    svc['complaintCategories'] is List
                                        ? (svc['complaintCategories'] as List)
                                            .map((x) => x.toString())
                                            .where((x) => x.isNotEmpty)
                                            .toList()
                                        : const <String>[];
                                const fallbackCategoryMap = {
                                  'water_supply': 'water',
                                  'geyser': 'geyser',
                                  'washing_machine': 'washing_machine',
                                  'fridge': 'fridge',
                                };
                                final category = serverCategories.isNotEmpty
                                    ? serverCategories.first
                                    : fallbackCategoryMap[svcType] ?? 'other';
                                final cat = Uri.encodeComponent(category);
                                context
                                    .push('/tenant/complaints?category=$cat');
                              },
                              icon: const Icon(Icons.report_problem_outlined,
                                  size: 16),
                              label: const Text('Report issue'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}

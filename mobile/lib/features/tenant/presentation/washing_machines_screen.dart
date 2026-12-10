import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../data/tenant_repository.dart';
import '../providers/tenant_providers.dart';

class TenantWashingMachinesScreen extends ConsumerStatefulWidget {
  const TenantWashingMachinesScreen({super.key});

  @override
  ConsumerState<TenantWashingMachinesScreen> createState() =>
      _TenantWashingMachinesScreenState();
}

class _TenantWashingMachinesScreenState
    extends ConsumerState<TenantWashingMachinesScreen> {
  String? _actionError;
  Timer? _countdownTimer;
  bool _expiryRefreshInFlight = false;

  @override
  void initState() {
    super.initState();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final machines =
          ref.read(tenantWashingMachinesProvider).valueOrNull?.machines ??
              const <Map<String, dynamic>>[];
      if (machines.isEmpty) return;

      final hasTimer = machines.any(
        (m) => (m['timerEndsAt']?.toString() ?? '').isNotEmpty,
      );
      if (hasTimer) {
        setState(() {});
      }

      final hasExpired = machines.any((m) {
        final endsAt = m['timerEndsAt']?.toString();
        if (endsAt == null || endsAt.isEmpty) return false;
        final endTime = DateTime.tryParse(endsAt);
        return endTime != null && endTime.isBefore(DateTime.now());
      });
      if (hasExpired && !_expiryRefreshInFlight) {
        _expiryRefreshInFlight = true;
        ref
            .read(tenantWashingMachinesProvider.notifier)
            .refresh()
            .whenComplete(() {
          _expiryRefreshInFlight = false;
        });
      }
    });
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    setState(() => _actionError = null);
    await ref.read(tenantWashingMachinesProvider.notifier).refresh();
  }

  Future<void> _claim(String machineId) async {
    setState(() => _actionError = null);
    try {
      await ref
          .read(tenantRepositoryProvider)
          .claimWashingMachine(machineId);
      await ref.read(tenantWashingMachinesProvider.notifier).refresh();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Machine claimed')),
        );
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _actionError = e.message);
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionError = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> _release(String machineId) async {
    setState(() => _actionError = null);
    try {
      await ref.read(tenantRepositoryProvider).releaseWashingMachine(machineId);
      await ref.read(tenantWashingMachinesProvider.notifier).refresh();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Machine released')),
        );
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _actionError = e.message);
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionError = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  String _remainingTime(String? timerEndsAt) {
    if (timerEndsAt == null || timerEndsAt.isEmpty) return '';
    final end = DateTime.tryParse(timerEndsAt);
    if (end == null) return '';
    final remaining = end.difference(DateTime.now());
    if (remaining.isNegative) return 'Time up';
    final hours = remaining.inHours;
    final minutes = remaining.inMinutes.remainder(60);
    final seconds = remaining.inSeconds.remainder(60);
    if (hours > 0) {
      return '${hours}h ${minutes.toString().padLeft(2, '0')}m';
    }
    return '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
  }

  bool _isClaimedByCurrentTenant(
    Map<String, dynamic>? currentUser,
    String? myTenantId,
  ) {
    if (currentUser == null || myTenantId == null) return false;
    final claimedUserId = currentUser['id']?.toString();
    return claimedUserId == myTenantId;
  }

  Color _statusDotColor(String status) {
    switch (status) {
      case 'available':
        return Colors.green;
      case 'in_use':
        return Colors.orange;
      case 'under_maintenance':
        return Colors.amber;
      case 'down':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  Color _statusLabelColor(String status) {
    switch (status) {
      case 'available':
        return Colors.green.shade700;
      case 'in_use':
        return Colors.orange.shade800;
      case 'under_maintenance':
        return Colors.amber.shade800;
      case 'down':
        return Colors.red.shade700;
      default:
        return Colors.grey.shade700;
    }
  }

  Color _statusBgColor(String status) {
    switch (status) {
      case 'available':
        return Colors.green.shade50;
      case 'in_use':
        return Colors.orange.shade50;
      case 'under_maintenance':
        return Colors.amber.shade50;
      case 'down':
        return Colors.red.shade50;
      default:
        return Colors.grey.shade50;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final machinesAsync = ref.watch(tenantWashingMachinesProvider);
    final myTenantId = ref.watch(authProvider).user?.tenantId;

    final data = machinesAsync.valueOrNull;
    final machines = data?.machines ?? const <Map<String, dynamic>>[];
    final floorInfo = data?.floorInfo;
    final loading = machinesAsync.isLoading && !machinesAsync.hasValue;
    final errObj = machinesAsync.hasError ? machinesAsync.error : null;
    final featureDisabled = errObj is ApiException && errObj.isFeatureDisabled;
    final loadError = errObj is ApiException
        ? errObj.message
        : errObj?.toString().replaceFirst('Exception: ', '');
    final error = _actionError ?? loadError;

    final floorName = floorInfo?['label']?.toString() ??
        'Floor ${floorInfo?['floorNumber'] ?? ''}';

    return Scaffold(
      appBar: AppBar(
        title: Text(
          floorInfo != null
              ? 'Washing Machines · $floorName'
              : 'Washing Machines',
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: loading
            ? const SkeletonList(cardCount: 4, height: 90)
            : featureDisabled
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: const [
                      SizedBox(height: 80),
                      FeatureDisabledWidget(
                        message:
                            'Washing machines are not enabled. Contact your PG manager.',
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (error != null) ErrorBanner(message: error),
                      if (machines.isEmpty)
                        const EmptyState(
                            message:
                                'No washing machines on your floor')
                      else
                        ...machines.map(
                          (m) =>
                              _buildMachineCard(context, theme, m, myTenantId),
                        ),
                    ],
                  ),
      ),
    );
  }

  Widget _buildMachineCard(
    BuildContext context,
    ThemeData theme,
    Map<String, dynamic> machine,
    String? myTenantId,
  ) {
    final status = machine['status']?.toString() ?? 'available';
    final label = machine['label']?.toString() ??
        'Machine ${machine['machineNumber'] ?? ''}';
    final machineNumber = machine['machineNumber'];
    final currentUser = machine['currentUser'] as Map<String, dynamic>?;
    final timerEndsAt = machine['timerEndsAt']?.toString();
    final remaining = _remainingTime(timerEndsAt);
    final isTimerActive = remaining.isNotEmpty && remaining != 'Time up';
    final isClaimedByMe = _isClaimedByCurrentTenant(currentUser, myTenantId);
    final dotColor = _statusDotColor(status);
    final bgColor = _statusBgColor(status);
    final labelColor = _statusLabelColor(status);

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Container(
        decoration: BoxDecoration(
          border: Border(left: BorderSide(color: dotColor, width: 4)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Header row
              Row(children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: dotColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(
                    Icons.local_laundry_service_outlined,
                    color: dotColor,
                    size: 22,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(label,
                          style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w700)),
                      if (machineNumber != null)
                        Text('Machine #$machineNumber',
                            style: theme.textTheme.bodySmall?.copyWith(
                                color:
                                    theme.colorScheme.onSurfaceVariant)),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: bgColor,
                    borderRadius: BorderRadius.circular(20),
                    border:
                        Border.all(color: dotColor.withValues(alpha: 0.3)),
                  ),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                            color: dotColor, shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                    Text(
                      status.replaceAll('_', ' '),
                      style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: labelColor),
                    ),
                  ]),
                ),
              ]),

              // Timer + claimed section
              if (isTimerActive || currentUser != null) ...[
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.surfaceContainerHighest
                        .withValues(alpha: 0.4),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(children: [
                    if (isTimerActive)
                      Row(children: [
                        const Icon(Icons.timer_outlined,
                            size: 16, color: Colors.orange),
                        const SizedBox(width: 6),
                        Text(
                          remaining,
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: remaining == 'Time up'
                                ? Colors.red
                                : Colors.orange.shade800,
                            fontFamily: 'monospace',
                          ),
                        ),
                      ]),
                    if (currentUser != null) ...[
                      if (isTimerActive) const SizedBox(height: 6),
                      Row(children: [
                        const Icon(Icons.person_outline,
                            size: 16, color: Colors.grey),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            '${currentUser['name'] ?? 'Someone'} (Room ${currentUser['room'] ?? '?'})',
                            style: theme.textTheme.bodySmall,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ]),
                    ],
                  ]),
                ),
              ],

              // Action buttons
              const SizedBox(height: 12),
              if (status == 'available')
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () =>
                        _claim(machine['_id']?.toString() ?? ''),
                    icon: const Icon(Icons.play_arrow, size: 18),
                    label: const Text('Claim'),
                    style: FilledButton.styleFrom(
                      backgroundColor: Colors.green.shade600,
                      foregroundColor: Colors.white,
                    ),
                  ),
                ),
              if (isClaimedByMe && status == 'in_use')
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: () =>
                        _release(machine['_id']?.toString() ?? ''),
                    icon: const Icon(Icons.stop, size: 18),
                    label: const Text('Release'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.orange.shade800,
                      side:
                          BorderSide(color: Colors.orange.shade300),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

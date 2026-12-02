import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../data/tenant_repository.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../../../core/utils/user_error_message.dart';

class TenantWashingMachinesScreen extends ConsumerStatefulWidget {
  const TenantWashingMachinesScreen({super.key});

  @override
  ConsumerState<TenantWashingMachinesScreen> createState() =>
      _TenantWashingMachinesScreenState();
}

class _TenantWashingMachinesScreenState
    extends ConsumerState<TenantWashingMachinesScreen> {
  bool _loading = true;
  String? _error;
  bool _featureDisabled = false;
  List<Map<String, dynamic>> _machines = [];
  Map<String, dynamic>? _floorInfo;
  Timer? _countdownTimer;
  String? _myTenantId;
  String? _claimingId;
  String? _releasingId;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _featureDisabled = false;
    });

    try {
      final repo = ref.read(tenantRepositoryProvider);

      // 1. Store tenantId for ownership comparison
      final me = await repo.myAuthProfile();
      if (me != null) {
        _myTenantId = me['tenantId']?.toString();
      }

      // 2. Tenant-scoped list (server resolves the caller's floor in one hop).
      // Falls back to the floor route when the direct list is unavailable.
      List<Map<String, dynamic>> machines = [];
      var directListUnavailable = false;
      try {
        machines = await repo.myWashingMachines();
      } on ApiException catch (e) {
        if (e.statusCode == 404) {
          directListUnavailable = true;
        } else {
          rethrow;
        }
      }
      if (!mounted) return;
      if (directListUnavailable) {
        final floorId =
            _myTenantId != null ? await repo.myFloorId(_myTenantId!) : null;
        if (!mounted) return;
        if (floorId == null || floorId.isEmpty) {
          setState(() {
            _error = 'Could not determine your floor. Contact the PG manager.';
            _loading = false;
          });
          return;
        }

        // 3. Fallback: fetch machines for this floor
        final data = await repo.floorWashingMachines(floorId);
        if (!mounted) return;

        setState(() {
          _floorInfo = data?['floor'] as Map<String, dynamic>?;
          final rawMachines = data?['machines'];
          if (rawMachines is List) {
            _machines = rawMachines
                .whereType<Map>()
                .map((e) => Map<String, dynamic>.from(e))
                .toList();
          }
          _loading = false;
        });

        _startCountdown();
        return;
      }

      setState(() {
        _machines = machines;
        _floorInfo = null;
        _loading = false;
      });

      _startCountdown();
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

  void _startCountdown() {
    _countdownTimer?.cancel();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {});
      if (_machines.any((m) {
        final endsAt = m['timerEndsAt']?.toString();
        if (endsAt == null || endsAt.isEmpty) return false;
        final endTime = DateTime.tryParse(endsAt);
        return endTime != null && endTime.isBefore(DateTime.now());
      })) {
        _load();
      }
    });
  }

  Future<void> _claim(String machineId) async {
    setState(() {
      _error = null;
      _claimingId = machineId;
    });
    try {
      await ref.read(tenantRepositoryProvider).claimWashingMachine(machineId);
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Machine claimed')),
        );
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = userErrorMessage(e));
    } finally {
      if (mounted) setState(() => _claimingId = null);
    }
  }

  Future<void> _release(String machineId) async {
    setState(() {
      _error = null;
      _releasingId = machineId;
    });
    try {
      await ref.read(tenantRepositoryProvider).releaseWashingMachine(machineId);
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Machine released')),
        );
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = userErrorMessage(e));
    } finally {
      if (mounted) setState(() => _releasingId = null);
    }
  }

  bool _isClaimedByCurrentTenant(Map<String, dynamic>? currentUser) {
    if (currentUser == null || _myTenantId == null) return false;
    final claimedUserId = currentUser['id']?.toString();
    return claimedUserId == _myTenantId;
  }

  Color _statusColor(String status, Brightness brightness) {
    switch (status) {
      case 'available':
        return brightness == Brightness.dark
            ? AppTheme.successDark
            : AppTheme.success;
      case 'in_use':
      case 'under_maintenance':
        return brightness == Brightness.dark
            ? AppTheme.warningDark
            : AppTheme.warningText;
      case 'down':
        return brightness == Brightness.dark
            ? AppTheme.dangerDark
            : AppTheme.dangerText;
      default:
        return brightness == Brightness.dark
            ? AppTheme.mutedSoft
            : AppTheme.muted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final floorName = _floorInfo?['label']?.toString() ??
        'Floor ${_floorInfo?['floorNumber'] ?? ''}';

    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: Text(
          _floorInfo != null
              ? 'Washing Machines · $floorName'
              : 'Washing Machines',
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const SkeletonList(cardCount: 4, height: 90)
            : _featureDisabled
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
                      if (_error != null)
                        ErrorBanner(message: _error!, onRetry: _load),
                      if (_machines.isEmpty && _error == null)
                        _buildEmptyUtilityRoom(context)
                      else
                        _buildMachineRoom(context, theme),
                    ],
                  ),
      ),
    );
  }

  Widget _buildMachineRoom(BuildContext context, ThemeData theme) {
    final cards = _machines
        .map((machine) => _buildMachineCard(context, theme, machine))
        .toList();
    return LayoutBuilder(builder: (context, constraints) {
      if (constraints.maxWidth < 680) {
        return Column(children: [
          ...cards,
          _buildRoomTruth(context),
        ]);
      }
      const gap = 12.0;
      final itemWidth = (constraints.maxWidth - gap) / 2;
      final rows = <Widget>[];
      var index = 0;
      while (index + 1 < cards.length) {
        rows.add(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: itemWidth, child: cards[index]),
          const SizedBox(width: gap),
          SizedBox(width: itemWidth, child: cards[index + 1]),
        ]));
        index += 2;
      }
      if (index < cards.length) {
        rows.add(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: itemWidth, child: cards[index]),
          const SizedBox(width: gap),
          SizedBox(width: itemWidth, child: _buildRoomTruth(context)),
        ]));
      } else {
        rows.add(_buildRoomTruth(context));
      }
      return Column(children: rows);
    });
  }

  Widget _buildEmptyUtilityRoom(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = AppTheme.tokensOf(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: tokens.card,
        border: Border.all(color: tokens.border, width: tokens.borderWidth),
        borderRadius: BorderRadius.circular(tokens.radius),
      ),
      child: Column(children: [
        SizedBox(
          width: 132,
          height: 170,
          child: CustomPaint(
            painter: WashingMachinePainter(
              enamel: tokens.card,
              line: tokens.muted,
              ring: tokens.muted,
              face: tokens.bg,
              progress: null,
            ),
          ),
        ),
        const SizedBox(height: 12),
        Text('No washing machines on your floor',
            style: theme.textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w800),
            textAlign: TextAlign.center),
        const SizedBox(height: 6),
        Text(
          'The utility room is empty for this floor. Contact the PG office if a machine should be listed here.',
          style: theme.textTheme.bodyMedium?.copyWith(color: tokens.muted),
          textAlign: TextAlign.center,
        ),
      ]),
    );
  }

  Widget _buildRoomTruth(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = AppTheme.tokensOf(context);
    final free = _machines.where((m) => m['status'] == 'available').length;
    final inUse = _machines.where((m) => m['status'] == 'in_use').length;
    final maintenance =
        _machines.where((m) => m['status'] == 'under_maintenance').length;
    final down = _machines.where((m) => m['status'] == 'down').length;
    Widget row(String label, int count) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child:
              Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            Text(label,
                style:
                    theme.textTheme.bodySmall?.copyWith(color: tokens.muted)),
            Text('$count',
                style: theme.textTheme.bodySmall?.copyWith(
                    fontFamily: 'monospace', fontWeight: FontWeight.w800)),
          ]),
        );
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 4),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.card,
        border: Border.all(color: tokens.border, width: tokens.borderWidth),
        borderRadius: BorderRadius.circular(tokens.radius),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('Utility room truth',
            style: theme.textTheme.titleSmall
                ?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        row('Free', free),
        row('In use', inUse),
        row('Maintenance', maintenance),
        row('Out of service', down),
        const SizedBox(height: 8),
        Text(
          'Timers come from the machine. When no timer is running, only the machine state is shown.',
          style: theme.textTheme.bodySmall?.copyWith(color: tokens.muted),
        ),
      ]),
    );
  }

  String _clockTime(String? iso) {
    if (iso == null || iso.isEmpty) return '';
    final end = DateTime.tryParse(iso)?.toLocal();
    if (end == null) return '';
    return '${end.hour.toString().padLeft(2, '0')}:${end.minute.toString().padLeft(2, '0')}';
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'available':
        return 'Available';
      case 'in_use':
        return 'In use';
      case 'under_maintenance':
        return 'Maintenance';
      case 'down':
        return 'Out of service';
      default:
        return 'Unknown';
    }
  }

  String _truthLine(String status, bool mine, String? timerEndsAt) {
    final at = _clockTime(timerEndsAt);
    if (status == 'available') return 'Free now';
    if (status == 'under_maintenance') return 'Maintenance';
    if (status == 'down') return 'Out of service';
    if (status == 'in_use') {
      if (at.isNotEmpty && mine) return 'Yours until $at';
      if (at.isNotEmpty) return 'Free at $at';
      return mine ? 'Yours' : 'In use';
    }
    return 'State unknown';
  }

  double? _timerProgress(Map<String, dynamic> machine) {
    final end = DateTime.tryParse(machine['timerEndsAt']?.toString() ?? '');
    if (end == null) return null;
    final minutes = (machine['timerDuration'] as num?)?.toDouble() ?? 50;
    final left = end.difference(DateTime.now()).inSeconds.toDouble();
    return (left / (minutes * 60)).clamp(0.0, 1.0);
  }

  Widget _buildMachineCard(
    BuildContext context,
    ThemeData theme,
    Map<String, dynamic> machine,
  ) {
    final status = machine['status']?.toString() ?? 'available';
    final number = machine['machineNumber']?.toString() ?? '?';
    final floor = machine['floorLabel']?.toString() ??
        (machine['floor'] as Map?)?['label']?.toString() ??
        'Your floor';
    final currentUser = machine['currentUser'] as Map<String, dynamic>?;
    final timerEndsAt = machine['timerEndsAt']?.toString();
    final mine = _isClaimedByCurrentTenant(currentUser);
    final brightness = Theme.of(context).brightness;
    final tokens = AppTheme.tokensOf(context);
    final statusColor = _statusColor(status, brightness);
    final id = machine['_id']?.toString() ?? machine['id']?.toString() ?? '';
    final room = currentUser?['room']?.toString();

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.card,
        border: Border.all(color: tokens.border, width: tokens.borderWidth),
        borderRadius: BorderRadius.circular(tokens.radius),
      ),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 170,
          height: 220,
          child: CustomPaint(
            painter: WashingMachinePainter(
              enamel: tokens.card,
              line: tokens.text,
              ring: statusColor,
              face: tokens.bg,
              progress: _timerProgress(machine),
            ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Machine $number',
                style: theme.textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 2),
            Text(floor,
                style:
                    theme.textTheme.bodySmall?.copyWith(color: tokens.muted)),
            const SizedBox(height: 12),
            Row(children: [
              Container(
                width: 7,
                height: 7,
                decoration:
                    BoxDecoration(color: statusColor, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(_statusLabel(status),
                  style: theme.textTheme.bodySmall
                      ?.copyWith(fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(height: 6),
            Text(
              _truthLine(status, mine, timerEndsAt),
              style: theme.textTheme.bodyLarge?.copyWith(
                fontFamily: 'monospace',
                fontWeight: FontWeight.w800,
              ),
            ),
            if (status == 'in_use' && currentUser != null) ...[
              const SizedBox(height: 4),
              Text(
                mine
                    ? 'Claimed by you'
                    : 'In use${room == null || room.isEmpty ? '' : ' · Room $room'}',
                style:
                    theme.textTheme.bodySmall?.copyWith(color: tokens.muted),
              ),
            ],
            const SizedBox(height: 18),
            if (status == 'available')
              Align(
                alignment: Alignment.centerRight,
                child: FilledButton(
                  onPressed: _claimingId == null ? () => _claim(id) : null,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(78, 34),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                  ),
                  child: Text(_claimingId == id ? 'Claiming...' : 'Claim'),
                ),
              ),
            if (mine && status == 'in_use')
              Align(
                alignment: Alignment.centerRight,
                child: OutlinedButton(
                  onPressed: _releasingId == null ? () => _release(id) : null,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(82, 34),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    foregroundColor: tokens.text,
                    side: BorderSide(color: tokens.border),
                  ),
                  child: Text(_releasingId == id ? 'Releasing...' : 'Release'),
                ),
              ),
          ]),
        ),
      ]),
    );
  }
}

class WashingMachinePainter extends CustomPainter {
  const WashingMachinePainter({
    required this.enamel,
    required this.line,
    required this.ring,
    required this.face,
    required this.progress,
  });

  final Color enamel;
  final Color line;
  final Color ring;
  final Color face;
  final double? progress;

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = Paint()
      ..color = line
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final body = RRect.fromRectAndRadius(
      Rect.fromLTWH(5, 2, size.width - 10, size.height - 4),
      const Radius.circular(10),
    );
    canvas.drawRRect(body, Paint()..color = enamel);
    canvas.drawRRect(body, stroke);
    final panel = size.height * 0.22;
    canvas.drawLine(Offset(7, panel), Offset(size.width - 7, panel), stroke);
    canvas.drawCircle(Offset(size.width - 18, panel / 2 + 1), 4, stroke);
    canvas.drawLine(
      Offset(14, panel / 2 + 1),
      Offset(size.width * 0.43, panel / 2 + 1),
      stroke,
    );
    final center = Offset(size.width / 2, size.height * 0.62);
    final radius = size.width * 0.28;
    final ringPaint = Paint()
      ..color = ring
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    canvas.drawCircle(center, radius + 4, ringPaint);
    if (progress != null) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius + 4),
        -1.5708,
        6.2832 * progress!,
        false,
        stroke,
      );
    }
    canvas.drawCircle(center, radius, Paint()..color = face);
    canvas.drawCircle(center, radius, stroke);
    canvas.drawCircle(center, radius * 0.58, stroke);
    canvas.drawLine(
      Offset(center.dx - radius * 0.32, center.dy),
      Offset(center.dx + radius * 0.32, center.dy),
      stroke,
    );
    final floorPaint = Paint()
      ..color = line.withValues(alpha: 0.28)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(10, size.height - 1),
      Offset(size.width - 10, size.height - 1),
      floorPaint,
    );
    canvas.drawLine(
      Offset(size.width * 0.28, size.height - 3),
      Offset(size.width * 0.28, size.height - 8),
      stroke,
    );
    canvas.drawLine(
      Offset(size.width * 0.72, size.height - 3),
      Offset(size.width * 0.72, size.height - 8),
      stroke,
    );
  }

  @override
  bool shouldRepaint(WashingMachinePainter old) =>
      old.enamel != enamel ||
      old.line != line ||
      old.ring != ring ||
      old.face != face ||
      old.progress != progress;
}

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/bed_line_illustration.dart';
import '../../shared/widgets/portal_widgets.dart';
import '../providers/tenant_context_provider.dart';
import 'home_screen.dart';
import '../../../core/utils/user_error_message.dart';
import '../../../core/widgets/toast.dart';

class TenantMyRoomScreen extends ConsumerStatefulWidget {
  const TenantMyRoomScreen({super.key});

  @override
  ConsumerState<TenantMyRoomScreen> createState() => _TenantMyRoomScreenState();
}

class _TenantMyRoomScreenState extends ConsumerState<TenantMyRoomScreen> {
  Map<String, dynamic>? _room;
  bool _loading = true;
  String? _error;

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
      final hadCachedRoom =
          !forceRefresh && ref.read(tenantContextProvider).hasRoom;
      var ctx = await contextNotifier.resolve(
        forceRefresh: forceRefresh,
        requireRoom: true,
      );
      if (!mounted) return;

      var roomId = ctx.roomId;
      if (roomId == null || roomId.isEmpty) {
        setState(() {
          _room = null;
          _loading = false;
        });
        return;
      }

      Map<String, dynamic>? data;
      try {
        data = await repo.roomDetails(
          roomId,
          tenantId: ctx.tenantId,
          bedId: ctx.bedId,
          moveInDate: ctx.moveInDate,
          monthlyRent: ctx.monthlyRent,
          depositPaid: ctx.depositPaid,
        );
      } on ApiException catch (e) {
        if (hadCachedRoom && (e.statusCode == 403 || e.statusCode == 404)) {
          contextNotifier.clear();
          ctx = await contextNotifier.resolve(
            forceRefresh: true,
            requireRoom: true,
          );
          if (!mounted) return;
          roomId = ctx.roomId;
          if (roomId == null || roomId.isEmpty) {
            setState(() {
              _room = null;
              _loading = false;
            });
            return;
          }
          data = await repo.roomDetails(
            roomId,
            tenantId: ctx.tenantId,
            bedId: ctx.bedId,
            moveInDate: ctx.moveInDate,
            monthlyRent: ctx.monthlyRent,
            depositPaid: ctx.depositPaid,
          );
        } else {
          rethrow;
        }
      }
      if (!mounted) return;
      setState(() {
        _room = data;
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

  IconData _amenityIcon(String key) {
    switch (key.toLowerCase()) {
      case 'ac':
      case 'air_conditioner':
        return Icons.ac_unit_rounded;
      case 'geyser':
      case 'water_heater':
        return Icons.water_drop_rounded;
      case 'wifi':
        return Icons.wifi_rounded;
      case 'fan':
        return Icons.mode_fan_off_rounded;
      case 'lights':
      case 'light':
        return Icons.lightbulb_rounded;
      case 'washroom':
      case 'bathroom':
        return Icons.bathtub_rounded;
      case 'cupboard':
      case 'wardrobe':
        return Icons.door_sliding_rounded;
      default:
        return Icons.check_circle_outline_rounded;
    }
  }

  String _amenityLabel(String key) {
    const labels = {
      'ac': 'AC',
      'air_conditioner': 'AC',
      'bed': 'Bed',
      'cupboard': 'Cupboard',
      'wardrobe': 'Cupboard',
      'desk': 'Desk',
      'fan': 'Fan',
      'geyser': 'Geyser',
      'water_heater': 'Geyser',
      'wifi': 'Wi-Fi',
      'lights': 'Lights',
      'light': 'Light',
      'washroom': 'Washroom',
      'bathroom': 'Washroom',
    };
    final lower = key.toLowerCase();
    if (labels.containsKey(lower)) return labels[lower]!;
    final words = lower.split('_').where((word) => word.isNotEmpty).map(
          (word) => word[0].toUpperCase() + word.substring(1),
        );
    return words.isEmpty ? 'Appliance' : words.join(' ');
  }

  void _openReportIssueModal(BuildContext context, {String? category}) {
    final roomId = _room?['_id']?.toString() ?? _room?['id']?.toString();
    showModalBottomSheet<bool>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => _RaiseComplaintModalWrapper(
        roomId: roomId,
        initialCategory: category ?? 'other',
      ),
    ).then((submitted) {
      // Both have to be checked: the sheet resolves after an await, and the
      // context this widget was built with can outlive it.
      if (!mounted || !context.mounted) return;
      if (submitted != true) return;
      Toast.show(context, 'Issue reported successfully.',
          type: ToastType.success);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const TenantBackButton(),
        title: const Text('My Room & Roommates'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
            onPressed: () => _load(forceRefresh: true),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => _load(forceRefresh: true),
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: SkeletonList(count: 3),
              )
            : _error != null
                ? ListView(
                    padding: const EdgeInsets.all(24),
                    children: [
                      ErrorBanner(message: _error!, onRetry: _load),
                      const SizedBox(height: 24),
                      Center(
                        child: OutlinedButton.icon(
                          onPressed: _load,
                          icon: const Icon(Icons.refresh, size: 16),
                          label: const Text('Retry'),
                        ),
                      ),
                    ],
                  )
                : _room == null
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: const [
                          SizedBox(height: 80),
                          EmptyState(
                            message: 'No room assigned yet',
                            hint:
                                'The manager has not linked you to a room. Contact the office if this looks wrong.',
                          ),
                        ],
                      )
                    : _buildContent(context, _room!),
      ),
    );
  }

  Widget _buildContent(BuildContext context, Map<String, dynamic> room) {
    final colorScheme = Theme.of(context).colorScheme;
    final roomNumber = room['roomNumber']?.toString() ?? '--';
    final sharingType = room['sharingType'] ?? 2;
    final floor = room['floor'] as Map?;
    final floorLabel = floor?['label']?.toString() ?? 'Floor';
    final myBedId = room['myBedId']?.toString() ?? 'A';
    final beds = (room['beds'] as List?)?.whereType<Map>().toList() ?? [];
    final amenities =
        (room['roomAmenities'] as List?)?.whereType<Map>().toList() ?? [];
    final photos =
        (room['photos'] as List?)?.whereType<String>().toList() ?? [];
    final occupiedCount = beds.where((b) => b['isOccupied'] == true).length;
    final myRent = room['myMonthlyRent'] as num?;
    final myDeposit = room['myDepositPaid'] as num?;
    final myMoveIn = room['myMoveInDate'];

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      children: [
        // ── Room Hero Banner ──
        Card(
          elevation: 0,
          color: AppTheme.brand.withValues(alpha: 0.06),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(color: AppTheme.brand.withValues(alpha: 0.2)),
          ),
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'ROOM $roomNumber',
                          style: Theme.of(context)
                              .textTheme
                              .headlineSmall
                              ?.copyWith(
                                fontWeight: FontWeight.w900,
                                letterSpacing: 0.5,
                                color: colorScheme.primary,
                              ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '$floorLabel · $sharingType Sharing Room',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: AppTheme.brand,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.bed,
                              color: AppTheme.onBrand, size: 14),
                          const SizedBox(width: 4),
                          Text(
                            'Bed $myBedId',
                            style: TextStyle(
                              color: AppTheme.onBrand,
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surface,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                        color:
                            colorScheme.outlineVariant.withValues(alpha: 0.5)),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      _heroStat(
                          'Occupancy', '$occupiedCount / $sharingType Beds'),
                      Container(
                          width: 1,
                          height: 28,
                          color: colorScheme.outlineVariant),
                      _heroStat(
                          'Rent', myRent != null ? formatMoney(myRent) : '--'),
                      Container(
                          width: 1,
                          height: 28,
                          color: colorScheme.outlineVariant),
                      _heroStat('Deposit',
                          myDeposit != null ? formatMoney(myDeposit) : '--'),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),

        // ── Visual Bed Blueprint ──
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'ROOM BED BLUEPRINT',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.8,
                color: AppTheme.tokensOf(context).text,
              ),
            ),
            Text(
              '$sharingType Sharing',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),

        _BedBlueprintCards(
          beds: beds,
          amenities: amenities,
          myBedId: myBedId,
          myMoveIn: myMoveIn,
          myRent: myRent,
        ),
        const SizedBox(height: 20),

        // ── Roommates Directory ──
        Text(
          'ROOMMATES DIRECTORY',
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            letterSpacing: 0.8,
            color: AppTheme.tokensOf(context).text,
          ),
        ),
        const SizedBox(height: 10),

        Card(
          child: Column(
            children: beds.map((b) {
              final bedId = b['bedId']?.toString() ?? '--';
              final isOccupied = b['isOccupied'] == true;
              final isMyBed = bedId == myBedId;
              final tenantName = b['tenantName']?.toString();

              return ListTile(
                leading: CircleAvatar(
                  radius: 18,
                  backgroundColor: isMyBed
                      ? AppTheme.brand.withValues(alpha: 0.15)
                      : isOccupied
                          ? colorScheme.surfaceContainerHighest
                          : colorScheme.surface,
                  child: Text(
                    isMyBed
                        ? 'Me'
                        : isOccupied
                            ? (tenantName != null && tenantName.isNotEmpty
                                ? tenantName
                                    .trim()
                                    .split(RegExp(r'\s+'))
                                    .where((x) => x.isNotEmpty)
                                    .take(2)
                                    .map((x) => x[0].toUpperCase())
                                    .join()
                                : 'R')
                            : '-',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                      color: isMyBed
                          ? AppTheme.brand
                          : colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
                title: Text(
                  isMyBed
                      ? 'You (Bed $bedId)'
                      : isOccupied
                          ? (tenantName ?? 'Roommate')
                          : 'Bed $bedId (Vacant)',
                  style: TextStyle(
                    fontWeight: isMyBed ? FontWeight.w800 : FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                subtitle: Text(
                  isMyBed
                      ? 'Assigned occupant'
                      : isOccupied
                          ? 'Co-resident · Bed $bedId'
                          : 'Open bed position',
                  style: const TextStyle(fontSize: 12),
                ),
                trailing: StatusChip(
                  label: isMyBed
                      ? 'Your Bed'
                      : isOccupied
                          ? 'Active'
                          : 'Vacant',
                ),
              );
            }).toList(),
          ),
        ),
        const SizedBox(height: 20),

        // ── In-Room Amenities & Appliance Health ──
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                'IN-ROOM AMENITIES & APPLIANCES',
                maxLines: 2,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.8,
                  color: AppTheme.tokensOf(context).text,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),

        if (amenities.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Icon(Icons.info_outline,
                      color: colorScheme.outline, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'No appliance recorded for this room.',
                      style: TextStyle(
                          fontSize: 12, color: colorScheme.onSurfaceVariant),
                    ),
                  ),
                ],
              ),
            ),
          )
        else
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: amenities.map((a) {
                  final key = a['amenityKey']?.toString() ?? 'other';
                  final status = a['status']?.toString() ?? 'operational';
                  final icon = _amenityIcon(key);

                  return Padding(
                    padding:
                        const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
                    child: Row(
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: colorScheme.surfaceContainerHighest,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Icon(icon,
                              size: 18, color: colorScheme.onSurfaceVariant),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            _amenityLabel(key),
                            style: const TextStyle(
                                fontWeight: FontWeight.w700, fontSize: 13),
                          ),
                        ),
                        StatusChip(label: status),
                        const SizedBox(width: 4),
                        IconButton(
                          icon: const Icon(Icons.chevron_right, size: 18),
                          tooltip: 'Report issue for $key',
                          onPressed: () =>
                              _openReportIssueModal(context, category: key),
                        ),
                      ],
                    ),
                  );
                }).toList(),
              ),
            ),
          ),
        const SizedBox(height: 20),

        // ── Room Photos ──
        if (photos.isNotEmpty) ...[
          Text(
            'ROOM PHOTOS (${photos.length})',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.8,
              color: colorScheme.outline,
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 120,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: photos.length,
              separatorBuilder: (_, __) => const SizedBox(width: 10),
              itemBuilder: (context, idx) {
                return ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Image.network(
                    photos[idx],
                    width: 160,
                    height: 120,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => Container(
                      width: 160,
                      height: 120,
                      color: colorScheme.surfaceContainerHighest,
                      alignment: Alignment.center,
                      child: const Icon(Icons.broken_image_outlined),
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 20),
        ],

        // ── Action: Quick Report Issue Button ──
        FilledButton.icon(
          onPressed: () => _openReportIssueModal(context),
          icon: const Icon(Icons.report_problem_outlined, size: 18),
          label: const Text('Report Issue in Room'),
        ),
        const SizedBox(height: 32),
      ],
    );
  }

  Widget _heroStat(String label, String value) {
    return Column(
      children: [
        Text(
          label,
          style: TextStyle(
              fontSize: 11,
              color: AppTheme.mutedFor(context),
              fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
        ),
      ],
    );
  }
}

IconData _bedAmenityIcon(String? key) {
  switch (key) {
    case 'lamp':
    case 'bedside_lamp':
      return Icons.light_outlined;
    case 'locker':
      return Icons.lock_outline;
    case 'window':
      return Icons.window_outlined;
    default:
      return Icons.check_circle_outline;
  }
}

class _BedBlueprintCards extends StatelessWidget {
  const _BedBlueprintCards({
    required this.beds,
    required this.amenities,
    required this.myBedId,
    required this.myMoveIn,
    required this.myRent,
  });

  final List<Map<dynamic, dynamic>> beds;
  final List<Map<dynamic, dynamic>> amenities;
  final String? myBedId;
  final dynamic myMoveIn;
  final num? myRent;

  @override
  Widget build(BuildContext context) {
    const spacing = 12.0;
    return LayoutBuilder(
      builder: (context, constraints) {
        final perRow = constraints.maxWidth >= 560 ? 2 : 1;
        final rows = <Widget>[];
        for (var i = 0; i < beds.length; i += perRow) {
          final chunk = beds.skip(i).take(perRow).toList();
          rows.add(
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var j = 0; j < chunk.length; j++) ...[
                  if (j > 0) const SizedBox(width: spacing),
                  Expanded(
                    child: _BedBlueprintCard(
                      bed: chunk[j],
                      amenities: amenities,
                      myBedId: myBedId,
                      myMoveIn: myMoveIn,
                      myRent: myRent,
                    ),
                  ),
                ],
              ],
            ),
          );
          if (i + perRow < beds.length) {
            rows.add(const SizedBox(height: spacing));
          }
        }
        return Column(children: rows);
      },
    );
  }
}

class _BedBlueprintCard extends StatelessWidget {
  const _BedBlueprintCard({
    required this.bed,
    required this.amenities,
    required this.myBedId,
    required this.myMoveIn,
    required this.myRent,
  });

  final Map<dynamic, dynamic> bed;
  final List<Map<dynamic, dynamic>> amenities;
  final String? myBedId;
  final dynamic myMoveIn;
  final num? myRent;

  @override
  Widget build(BuildContext context) {
    final tokens = AppTheme.tokensOf(context);
    final bedId = bed['bedId']?.toString() ?? '--';
    final isOccupied = bed['isOccupied'] == true;
    final isMyBed = bedId == myBedId;
    final tenantName = bed['tenantName']?.toString();
    final occupantName = isMyBed
        ? 'You'
        : isOccupied
            ? (tenantName ?? 'Roommate')
            : 'Available';
    final since = isMyBed
        ? (bed['tenantMoveInDate'] ?? myMoveIn)
        : bed['tenantMoveInDate'];
    final rent = isMyBed
        ? (bed['tenantMonthlyRent'] as num? ?? myRent)
        : bed['tenantMonthlyRent'] as num?;
    final bedAmenities = amenities
        .where((a) {
          final direct = a['bedId']?.toString();
          final list = (a['bedIds'] as List?)?.map((x) => x.toString());
          return direct == bedId || (list?.contains(bedId) ?? false);
        })
        .take(3)
        .toList();
    final initials = occupantName
        .trim()
        .split(RegExp(r'\s+'))
        .where((x) => x.isNotEmpty)
        .take(2)
        .map((x) => x[0].toUpperCase())
        .join();

    return Container(
      decoration: BoxDecoration(
        color: isMyBed ? tokens.accent.withValues(alpha: 0.08) : tokens.card,
        borderRadius: BorderRadius.circular(tokens.radius),
        border: Border.all(
          color: isMyBed ? tokens.accent : tokens.border,
          width: isMyBed ? tokens.borderWidth + 1 : tokens.borderWidth,
        ),
      ),
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Bed $bedId',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                    color: isMyBed ? tokens.accent : tokens.text,
                  ),
                ),
              ),
              _BedStatusChip(
                label: isMyBed
                    ? 'Your bed'
                    : isOccupied
                        ? 'Co-occupant'
                        : 'Vacant',
              ),
            ],
          ),
          const SizedBox(height: 10),
          LayoutBuilder(
            builder: (context, cardConstraints) {
              final narrow = cardConstraints.maxWidth < 330;
              final illustrationWidth = narrow ? 96.0 : 138.0;
              return Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  SizedBox(
                    width: illustrationWidth,
                    child: BedLineIllustration(
                      color: isOccupied ? tokens.text : tokens.muted,
                      accentColor: tokens.accent,
                      outlineOnly: !isOccupied,
                      height: narrow ? 66 : 78,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            CircleAvatar(
                              radius: 15,
                              backgroundColor:
                                  tokens.accent.withValues(alpha: 0.12),
                              child: Text(
                                isOccupied ? initials : '+',
                                style: TextStyle(
                                  color: tokens.accent,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                occupantName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: tokens.text,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          isOccupied
                              ? (since != null
                                  ? 'Since ${formatDate(since)}'
                                  : 'Move-in date pending')
                              : 'Office can assign this bed',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10, color: tokens.muted),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          rent != null
                              ? '${formatMoney(rent)} / month'
                              : isOccupied
                                  ? 'Rent share pending'
                                  : 'Rent set on assignment',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: tokens.text,
                          ),
                        ),
                        if (bedAmenities.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              for (final a in bedAmenities)
                                Padding(
                                  padding: const EdgeInsets.only(right: 5),
                                  child: Icon(
                                    _bedAmenityIcon(
                                        a['amenityKey']?.toString()),
                                    size: 14,
                                    color: tokens.muted,
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _BedStatusChip extends StatelessWidget {
  const _BedStatusChip({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) {
    final tokens = AppTheme.tokensOf(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: tokens.accent.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: tokens.accent.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: tokens.accent,
          fontSize: 9,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

// ── Wrapper to launch the complaint sheet with preselected roomId and category ──

class _RaiseComplaintModalWrapper extends StatelessWidget {
  const _RaiseComplaintModalWrapper({
    required this.roomId,
    required this.initialCategory,
  });

  final String? roomId;
  final String initialCategory;

  @override
  Widget build(BuildContext context) {
    // Navigates into the complaints flow or displays modal
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: PortalSheetBody(
        top: 20,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Report Room Issue',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.of(context).pop(false),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Report a problem directly linked to your room and assigned bed.',
              style: TextStyle(
                fontSize: 13,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: () {
                Navigator.of(context).pop(false);
                context.push('/tenant/complaints?category=$initialCategory');
              },
              icon: const Icon(Icons.add_task),
              label: const Text('Open Complaint Form'),
            ),
            const SizedBox(height: 10),
          ],
        ),
      ),
    );
  }
}

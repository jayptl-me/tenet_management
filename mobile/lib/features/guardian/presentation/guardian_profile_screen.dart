import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/providers/auth_provider.dart';
import '../../shared/widgets/change_password_card.dart';
import '../../shared/widgets/portal_info_widgets.dart';
import '../../shared/widgets/portal_widgets.dart';
import 'guardian_sign_out.dart';
import 'ward_screen.dart';
import '../../../core/utils/user_error_message.dart';

class GuardianProfileScreen extends ConsumerStatefulWidget {
  const GuardianProfileScreen({super.key});

  @override
  ConsumerState<GuardianProfileScreen> createState() =>
      _GuardianProfileScreenState();
}

class _GuardianProfileScreenState extends ConsumerState<GuardianProfileScreen> {
  Map<String, dynamic>? _wardData;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ref.read(guardianRepositoryProvider).ward();
      if (!mounted) return;
      setState(() {
        _wardData = data;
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
  }

  @override
  Widget build(BuildContext context) {
    final authUser = ref.watch(authProvider).user;
    final guardianName =
        _wardData?['name']?.toString() ?? authUser?.name ?? 'Guardian';
    final guardianEmail =
        _wardData?['email']?.toString() ?? authUser?.email ?? '';
    final guardianPhone = _wardData?['phone']?.toString() ?? '';
    final relation = _wardData?['relation']?.toString() ?? '';
    final isEmergency = _wardData?['isEmergencyContact'] == true;

    final tenant = _wardData?['tenant'] as Map?;
    final tenantUser = tenant?['user'] as Map?;
    final tenantName = tenantUser?['name']?.toString() ?? 'Ward';
    final room = tenant?['room'] as Map?;
    final roomNumber = room?['roomNumber']?.toString() ?? '--';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Guardian Profile'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: _load,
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
            ? const SkeletonList(cardCount: 3, height: 110)
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    ErrorBanner(message: _error!, onRetry: _load),
                    const SizedBox(height: 12),
                  ],

                  // Guardian Account Card
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              CircleAvatar(
                                radius: 24,
                                backgroundColor:
                                    AppTheme.brand.withValues(alpha: 0.12),
                                child: Text(
                                  guardianName.isNotEmpty
                                      ? guardianName[0].toUpperCase()
                                      : 'G',
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w900,
                                    color: AppTheme.brand,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      guardianName,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 17,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      guardianEmail,
                                      style: TextStyle(
                                        fontSize: 13,
                                        color: Theme.of(context)
                                            .colorScheme
                                            .onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (isEmergency)
                                const StatusChip(label: 'Emergency contact'),
                            ],
                          ),
                          const Divider(height: 24),
                          PortalKeyValueRow(
                            label: 'Relationship',
                            value: relation.isNotEmpty
                                ? relation[0].toUpperCase() +
                                    relation.substring(1)
                                : 'Guardian',
                            labelFontSize: 13,
                            valueFontSize: 13,
                            flexibleValue: false,
                          ),
                          if (guardianPhone.isNotEmpty)
                            PortalKeyValueRow(
                              label: 'Phone',
                              value: guardianPhone,
                              labelFontSize: 13,
                              valueFontSize: 13,
                              flexibleValue: false,
                            ),
                          PortalKeyValueRow(
                            label: 'Linked ward',
                            value: '$tenantName (Room $roomNumber)',
                            labelFontSize: 13,
                            valueFontSize: 13,
                            flexibleValue: false,
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Change Password Section
                  const PortalSectionTitle('Change password', small: true),
                  const ChangePasswordCard(),
                  const SizedBox(height: 24),

                  // Sign out button
                  OutlinedButton.icon(
                    onPressed: () => confirmGuardianSignOut(context, ref),
                    icon: const Icon(Icons.logout, color: AppTheme.danger),
                    label: const Text(
                      'Sign out',
                      style: TextStyle(color: AppTheme.danger),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

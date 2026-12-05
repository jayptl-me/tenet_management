import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../auth/providers/auth_provider.dart';

class TenantMoreScreen extends ConsumerWidget {
  const TenantMoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();

    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.person_outline),
            title: const Text('My Profile'),
            subtitle: const Text('Room, rent, emergency contact'),
            onTap: () => context.push('/tenant/profile'),
          ),
          ListTile(
            leading: const Icon(Icons.meeting_room_outlined),
            title: const Text('My Room & Roommates'),
            subtitle: const Text('Bed layout, co-occupants, room amenities'),
            onTap: () => context.push('/tenant/room'),
          ),
          ListTile(
            leading: const Icon(Icons.report_problem_outlined),
            title: const Text('Complaints'),
            onTap: () => context.push('/tenant/complaints'),
          ),
          ListTile(
            leading: const Icon(Icons.room_service_outlined),
            title: const Text('Services & Amenities'),
            subtitle: const Text('Wi-Fi, water, lift operational health'),
            onTap: () => context.push('/tenant/services'),
          ),
          ListTile(
            leading: const Icon(Icons.bolt_outlined),
            title: const Text('Electricity & Submeters'),
            subtitle:
                const Text('Units consumed, tariff rates, occupant share'),
            onTap: () => context.push('/tenant/electricity'),
          ),
          if (features.messEnabled)
            ListTile(
              leading: const Icon(Icons.restaurant_outlined),
              title: const Text('Meals & menu'),
              onTap: () => context.push('/tenant/meals'),
            ),
          if (features.laundryEnabled)
            ListTile(
              leading: const Icon(Icons.local_laundry_service_outlined),
              title: const Text('Laundry'),
              onTap: () => context.push('/tenant/laundry'),
            ),
          if (features.laundryEnabled)
            ListTile(
              leading: const Icon(Icons.local_laundry_service_outlined),
              title: const Text('Washing Machines'),
              subtitle: const Text('Claim, timer, release'),
              onTap: () => context.push('/tenant/washing-machines'),
            ),
          if (features.noticeBoardEnabled)
            ListTile(
              leading: const Icon(Icons.campaign_outlined),
              title: const Text('Notices'),
              onTap: () => context.push('/tenant/notices'),
            ),
          ListTile(
            leading: const Icon(Icons.event_busy_outlined),
            title: const Text('Leave Applications'),
            subtitle: Text(
              features.leavesEnabled
                  ? 'Apply for leave'
                  : 'The office has turned this off.',
            ),
            enabled: features.leavesEnabled,
            onTap: features.leavesEnabled
                ? () => context.push('/tenant/leaves')
                : null,
          ),
          ListTile(
            leading: const Icon(Icons.how_to_reg_outlined),
            title: const Text('Attendance'),
            subtitle: Text(
              features.attendanceEnabled
                  ? 'Check in / check out'
                  : 'The office has turned this off.',
            ),
            enabled: features.attendanceEnabled,
            onTap: features.attendanceEnabled
                ? () => context.push('/tenant/attendance')
                : null,
          ),
          ListTile(
            leading: const Icon(Icons.settings_outlined),
            title: const Text('Settings'),
            subtitle: const Text('Theme and portal preferences'),
            onTap: () => context.push('/tenant/settings'),
          ),
          ListTile(
            leading: const Icon(Icons.notifications_outlined),
            title: const Text('Notifications'),
            onTap: () => context.push('/tenant/notifications'),
          ),
          if (features.visitorManagementEnabled) ...[
            const Divider(),
            ListTile(
              leading: const Icon(Icons.people_outline),
              title: const Text('Visitor portal'),
              subtitle: const Text('Manage pre-registered guests'),
              onTap: () => context.go('/visitor'),
            ),
          ],
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout),
            title: const Text('Sign out'),
            onTap: () async {
              await ref.read(authProvider.notifier).logout();
              if (context.mounted) context.go('/login');
            },
          ),
        ],
      ),
    );
  }
}

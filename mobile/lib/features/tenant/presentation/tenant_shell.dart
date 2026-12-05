import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../auth/providers/auth_provider.dart';

class TenantShell extends ConsumerWidget {
  const TenantShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();

    // Branch order matches app_router shell branches (0..4).
    // When visitors flag is off, hide branch 3 destination but keep branch indices
    // stable for go_router; user can still reach More for other modules.
    final destinations = <NavigationDestination>[
      const NavigationDestination(
        icon: Icon(Icons.home_outlined),
        selectedIcon: Icon(Icons.home),
        label: 'Home',
      ),
      const NavigationDestination(
        icon: Icon(Icons.receipt_long_outlined),
        selectedIcon: Icon(Icons.receipt_long),
        label: 'Invoices',
      ),
      const NavigationDestination(
        icon: Icon(Icons.payments_outlined),
        selectedIcon: Icon(Icons.payments),
        label: 'Pay',
      ),
      if (features.visitorManagementEnabled)
        const NavigationDestination(
          icon: Icon(Icons.people_outline),
          selectedIcon: Icon(Icons.people),
          label: 'Visitors',
        ),
      const NavigationDestination(
        icon: Icon(Icons.more_horiz),
        selectedIcon: Icon(Icons.more_horiz),
        label: 'More',
      ),
    ];

    // Map visible bar index -> shell branch index when visitors tab is omitted.
    List<int> branchMap;
    if (features.visitorManagementEnabled) {
      branchMap = const [0, 1, 2, 3, 4];
    } else {
      branchMap = const [0, 1, 2, 4];
    }

    final currentBranch = navigationShell.currentIndex;
    var selectedBarIndex = branchMap.indexOf(currentBranch);
    if (selectedBarIndex < 0) {
      // Landed on hidden visitors branch — bounce to More
      selectedBarIndex = branchMap.length - 1;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        navigationShell.goBranch(4);
      });
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final isDesktop = constraints.maxWidth >= 900;
        final selectedIndex =
            selectedBarIndex.clamp(0, destinations.length - 1);

        void selectDestination(int index) {
          final branch = branchMap[index];
          navigationShell.goBranch(branch);
        }

        return Scaffold(
          body: isDesktop
              ? Row(
                  children: [
                    NavigationRail(
                      extended: constraints.maxWidth >= 1220,
                      minExtendedWidth: 168,
                      selectedIndex: selectedIndex,
                      onDestinationSelected: selectDestination,
                      labelType: constraints.maxWidth >= 1220
                          ? NavigationRailLabelType.none
                          : NavigationRailLabelType.all,
                      destinations: destinations
                          .map(
                            (destination) => NavigationRailDestination(
                              icon: destination.icon,
                              selectedIcon: destination.selectedIcon,
                              label: Text(destination.label),
                            ),
                          )
                          .toList(),
                    ),
                    const VerticalDivider(width: 1),
                    Expanded(
                      child: Align(
                        alignment: Alignment.topCenter,
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 1180),
                          child: navigationShell,
                        ),
                      ),
                    ),
                  ],
                )
              : navigationShell,
          bottomNavigationBar: isDesktop
              ? null
              : NavigationBar(
                  selectedIndex: selectedIndex,
                  onDestinationSelected: selectDestination,
                  destinations: destinations,
                ),
          drawer: Drawer(
            child: SafeArea(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  DrawerHeader(
                    decoration: BoxDecoration(
                      color: Theme.of(context)
                          .colorScheme
                          .primary
                          .withValues(alpha: 0.08),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          features.pgName?.isNotEmpty == true
                              ? features.pgName!
                              : 'Tenant portal',
                          style: const TextStyle(
                              fontWeight: FontWeight.w800, fontSize: 18),
                        ),
                        const SizedBox(height: 8),
                        Text(user?.name ?? '',
                            style:
                                const TextStyle(fontWeight: FontWeight.w600)),
                        Text(
                          user?.email ?? '',
                          style: TextStyle(
                            color:
                                Theme.of(context).colorScheme.onSurfaceVariant,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ListTile(
                    leading: const Icon(Icons.person_outline),
                    title: const Text('My Profile'),
                    onTap: () {
                      Navigator.pop(context);
                      context.push('/tenant/profile');
                    },
                  ),
                  ListTile(
                    leading: const Icon(Icons.report_problem_outlined),
                    title: const Text('Complaints'),
                    onTap: () {
                      Navigator.pop(context);
                      context.push('/tenant/complaints');
                    },
                  ),
                  ListTile(
                    leading: const Icon(Icons.room_service_outlined),
                    title: const Text('Services & Amenities'),
                    onTap: () {
                      Navigator.pop(context);
                      context.push('/tenant/services');
                    },
                  ),
                  if (features.messEnabled)
                    ListTile(
                      leading: const Icon(Icons.restaurant_outlined),
                      title: const Text('Meals & menu'),
                      onTap: () {
                        Navigator.pop(context);
                        context.push('/tenant/meals');
                      },
                    ),
                  if (features.laundryEnabled)
                    ListTile(
                      leading: const Icon(Icons.local_laundry_service_outlined),
                      title: const Text('Laundry'),
                      onTap: () {
                        Navigator.pop(context);
                        context.push('/tenant/laundry');
                      },
                    ),
                  if (features.laundryEnabled)
                    ListTile(
                      leading: const Icon(Icons.local_laundry_service_outlined),
                      title: const Text('Washing Machines'),
                      onTap: () {
                        Navigator.pop(context);
                        context.push('/tenant/washing-machines');
                      },
                    ),
                  if (features.noticeBoardEnabled)
                    ListTile(
                      leading: const Icon(Icons.campaign_outlined),
                      title: const Text('Notices'),
                      onTap: () {
                        Navigator.pop(context);
                        context.push('/tenant/notices');
                      },
                    ),
                  ListTile(
                    leading: const Icon(Icons.event_busy_outlined),
                    title: const Text('Leave Applications'),
                    subtitle: features.leavesEnabled
                        ? null
                        : const Text('The office has turned this off.'),
                    enabled: features.leavesEnabled,
                    onTap: features.leavesEnabled
                        ? () {
                            Navigator.pop(context);
                            context.push('/tenant/leaves');
                          }
                        : null,
                  ),
                  ListTile(
                    leading: const Icon(Icons.how_to_reg_outlined),
                    title: const Text('Attendance'),
                    subtitle: features.attendanceEnabled
                        ? null
                        : const Text('The office has turned this off.'),
                    enabled: features.attendanceEnabled,
                    onTap: features.attendanceEnabled
                        ? () {
                            Navigator.pop(context);
                            context.push('/tenant/attendance');
                          }
                        : null,
                  ),
                  ListTile(
                    leading: const Icon(Icons.notifications_outlined),
                    title: const Text('Notifications'),
                    onTap: () {
                      Navigator.pop(context);
                      context.push('/tenant/notifications');
                    },
                  ),
                  const Spacer(),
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
            ),
          ),
        );
      },
    );
  }
}

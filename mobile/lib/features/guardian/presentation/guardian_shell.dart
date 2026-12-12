import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../auth/providers/auth_provider.dart';

class GuardianShell extends ConsumerWidget {
  const GuardianShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final featuresState = ref.watch(appFeaturesProvider);
    final features = featuresState.valueOrNull ?? const AppFeatures();
    final featuresLoaded = featuresState.hasValue;
    final destinations = <NavigationDestination>[
      const NavigationDestination(
        icon: Icon(Icons.shield_outlined),
        selectedIcon: Icon(Icons.shield),
        label: 'Ward',
      ),
      if (features.attendanceEnabled)
        const NavigationDestination(
          icon: Icon(Icons.calendar_month_outlined),
          selectedIcon: Icon(Icons.calendar_month),
          label: 'Attendance',
        ),
      const NavigationDestination(
        icon: Icon(Icons.event_busy_outlined),
        selectedIcon: Icon(Icons.event_busy),
        label: 'Leaves',
      ),
      if (features.noticeBoardEnabled)
        const NavigationDestination(
          icon: Icon(Icons.campaign_outlined),
          selectedIcon: Icon(Icons.campaign),
          label: 'Notices',
        ),
    ];
    final branchMap = <int>[
      0,
      if (features.attendanceEnabled) 1,
      2,
      if (features.noticeBoardEnabled) 3,
    ];
    var selectedIndex = branchMap.indexOf(navigationShell.currentIndex);
    if (selectedIndex < 0) {
      selectedIndex = 0;
      if (featuresLoaded) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          navigationShell.goBranch(0);
        });
      }
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final isDesktop = constraints.maxWidth >= 900;

        void selectDestination(int index) {
          navigationShell.goBranch(branchMap[index]);
        }

        return Scaffold(
          body: isDesktop
              ? Row(
                  children: [
                    NavigationRail(
                      extended: constraints.maxWidth >= 1100,
                      minExtendedWidth: 160,
                      selectedIndex: selectedIndex,
                      onDestinationSelected: selectDestination,
                      labelType: constraints.maxWidth >= 1100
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
                          constraints: const BoxConstraints(maxWidth: 980),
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
                children: [
                  const DrawerHeader(
                    child: Align(
                      alignment: Alignment.bottomLeft,
                      child: Text(
                        'Guardian portal',
                        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
                      ),
                    ),
                  ),
                  ListTile(
                    leading: const Icon(Icons.shield_outlined),
                    title: const Text('Ward'),
                    onTap: () {
                      Navigator.pop(context);
                      navigationShell.goBranch(0);
                    },
                  ),
                  if (features.attendanceEnabled)
                    ListTile(
                      leading: const Icon(Icons.calendar_month_outlined),
                      title: const Text('Attendance'),
                      onTap: () {
                        Navigator.pop(context);
                        navigationShell.goBranch(1);
                      },
                    ),
                  ListTile(
                    leading: const Icon(Icons.event_busy_outlined),
                    title: const Text('Leaves'),
                    onTap: () {
                      Navigator.pop(context);
                      navigationShell.goBranch(2);
                    },
                  ),
                  if (features.noticeBoardEnabled)
                    ListTile(
                      leading: const Icon(Icons.campaign_outlined),
                      title: const Text('Notices'),
                      onTap: () {
                        Navigator.pop(context);
                        navigationShell.goBranch(3);
                      },
                    ),
                  ListTile(
                    leading: const Icon(Icons.person_outline),
                    title: const Text('My Profile'),
                    onTap: () {
                      Navigator.pop(context);
                      context.push('/guardian/profile');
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

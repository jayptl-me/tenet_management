import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';

/// Dedicated Visitor portal shell (tenant-authenticated visitor management).
class VisitorShell extends ConsumerWidget {
  const VisitorShell({super.key, required this.child});

  final Widget child;

  static const _destinations = [
    NavigationDestination(icon: Icon(Icons.list_alt), label: 'My visitors'),
    NavigationDestination(icon: Icon(Icons.person_add_alt), label: 'Register'),
    NavigationDestination(icon: Icon(Icons.qr_code_2), label: 'Status'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final location = GoRouterState.of(context).uri.toString();

    int index = 0;
    if (location.contains('/visitor/register')) index = 1;
    if (location.contains('/visitor/status')) index = 2;

    void selectDestination(int selected) {
      switch (selected) {
        case 0:
          context.go('/visitor');
        case 1:
          context.go('/visitor/register');
        case 2:
          context.go('/visitor/status');
      }
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final isDesktop = constraints.maxWidth >= 900;
        return Scaffold(
          appBar: AppBar(
            title: const Text('Visitor portal'),
            leading: IconButton(
              icon: const Icon(Icons.arrow_back),
              tooltip: 'Back',
              onPressed: () {
                final role = ref.read(authProvider).user?.role;
                if (role?.name == 'tenant') {
                  context.go('/tenant');
                } else {
                  context.go('/login');
                }
              },
            ),
          ),
          body: isDesktop
              ? Row(
                  children: [
                    NavigationRail(
                      extended: constraints.maxWidth >= 1100,
                      minExtendedWidth: 160,
                      selectedIndex: index,
                      onDestinationSelected: selectDestination,
                      labelType: constraints.maxWidth >= 1100
                          ? NavigationRailLabelType.none
                          : NavigationRailLabelType.all,
                      destinations: _destinations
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
                          constraints: const BoxConstraints(maxWidth: 920),
                          child: child,
                        ),
                      ),
                    ),
                  ],
                )
              : child,
          bottomNavigationBar: isDesktop
              ? null
              : NavigationBar(
                  selectedIndex: index,
                  onDestinationSelected: selectDestination,
                  destinations: _destinations,
                ),
        );
      },
    );
  }
}

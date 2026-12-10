import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';

/// Dedicated Visitor portal shell (tenant-authenticated visitor management).
class VisitorShell extends ConsumerWidget {
  const VisitorShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
      body: navigationShell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: navigationShell.currentIndex,
        onDestinationSelected: navigationShell.goBranch,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.list_alt), label: 'My visitors'),
          NavigationDestination(icon: Icon(Icons.person_add_alt), label: 'Register'),
          NavigationDestination(icon: Icon(Icons.qr_code_2), label: 'Status'),
        ],
      ),
    );
  }
}

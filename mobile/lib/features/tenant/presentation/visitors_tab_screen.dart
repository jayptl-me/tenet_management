import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_features.dart';
import '../../visitor/presentation/visitor_home_screen.dart';

/// Tenant bottom-nav "Visitors" tab embeds visitor list and links to visitor portal.
class TenantVisitorsTabScreen extends ConsumerWidget {
  const TenantVisitorsTabScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final features =
        ref.watch(appFeaturesProvider).valueOrNull ?? const AppFeatures();
    final enabled = features.visitorManagementEnabled;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Visitors'),
        actions: [
          if (enabled)
            TextButton(
              onPressed: () => context.go('/visitor'),
              child: const Text('Open portal'),
            ),
        ],
      ),
      floatingActionButton: enabled
          ? FloatingActionButton.extended(
              onPressed: () => context.go('/visitor/register'),
              icon: const Icon(Icons.person_add_alt),
              label: const Text('Register'),
            )
          : null,
      body: const VisitorHomeScreen(),
    );
  }
}

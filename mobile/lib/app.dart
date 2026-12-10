import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/config/app_features.dart';
import 'core/config/env.dart';
import 'core/router/app_router.dart';
import 'core/theme/app_theme.dart';

class TenetPortalApp extends ConsumerWidget {
  const TenetPortalApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Eagerly trigger app-config fetch in parallel with AuthNotifier.restore()
    // so feature flags load concurrently on cold start before TenantShell mounts.
    ref.read(appFeaturesProvider);
    final router = ref.watch(goRouterProvider);

    return MaterialApp.router(
      title: Env.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      routerConfig: router,
    );
  }
}

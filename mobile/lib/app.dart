import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/config/env.dart';
import 'core/router/app_router.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_provider.dart';

class TenetPortalApp extends ConsumerWidget {
  const TenetPortalApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(goRouterProvider);
    final pref = ref.watch(themePreferenceProvider);

    return MaterialApp.router(
      title: Env.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(pref.id),
      darkTheme: AppTheme.dark(pref.id),
      themeMode: pref.mode,
      routerConfig: router,
    );
  }
}

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'app.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  if (kIsWeb) {
    FocusManager.instance.highlightStrategy = FocusHighlightStrategy.alwaysTraditional;
    GoRouter.optionURLReflectsImperativeAPIs = true;
  }
  runApp(
    const ProviderScope(
      child: TenetPortalApp(),
    ),
  );
}

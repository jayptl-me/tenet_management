import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:tenet_pg_portal/app.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';

class _StubAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _StubAppFeaturesNotifier() : super(const AsyncValue.data(AppFeatures()));

  @override
  Future<void> load() async {}
}

void main() {
  testWidgets('App boots into provider scope', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appFeaturesProvider.overrideWith((_) => _StubAppFeaturesNotifier()),
        ],
        child: const TenetPortalApp(),
      ),
    );
    await tester.pump();
    expect(find.byType(TenetPortalApp), findsOneWidget);
  });
}

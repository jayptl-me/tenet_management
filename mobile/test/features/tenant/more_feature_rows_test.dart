import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/more_screen.dart';

class AppFeaturesNotifierMock extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  AppFeaturesNotifierMock(AppFeatures features)
      : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

void main() {
  testWidgets('leave and attendance stay visible and disabled when off', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(500, 1200));
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appFeaturesProvider.overrideWith(
            (ref) => AppFeaturesNotifierMock(
              const AppFeatures(attendanceEnabled: false),
            ),
          ),
        ],
        child: const MaterialApp(home: TenantMoreScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Leave Applications'), findsOneWidget);
    expect(find.text('Attendance'), findsOneWidget);
    expect(find.text('The office has turned this off.'), findsNWidgets(2));

    final leaveTile = tester.widget<ListTile>(
      find.ancestor(
        of: find.text('Leave Applications'),
        matching: find.byType(ListTile),
      ),
    );
    final attendanceTile = tester.widget<ListTile>(
      find.ancestor(
        of: find.text('Attendance'),
        matching: find.byType(ListTile),
      ),
    );
    expect(leaveTile.enabled, isFalse);
    expect(attendanceTile.enabled, isFalse);
  });
}

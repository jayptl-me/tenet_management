import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/my_room_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [tenantRepositoryProvider.overrideWithValue(repo)],
      child: const MaterialApp(home: TenantMyRoomScreen()),
    );
  }

  Map<String, dynamic> roomWithAmenities() {
    return {
      '_id': 'room-1',
      'roomNumber': 'R02',
      'sharingType': 2,
      'myBedId': 'A',
      'floor': {'label': 'First Floor'},
      'beds': [
        {'bedId': 'A', 'isOccupied': true, 'tenantName': 'You'},
        {'bedId': 'B', 'isOccupied': true, 'tenantName': 'Priya Mehta'},
      ],
      'roomAmenities': [
        {'amenityKey': 'fan', 'status': 'operational'},
        {'amenityKey': 'geyser', 'status': 'operational'},
      ],
      'photos': <String>[],
    };
  }

  testWidgets('room lists appliances and keeps one report control',
      (tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    when(() => repo.myRoomDetails())
        .thenAnswer((_) async => roomWithAmenities());

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Fan'), findsOneWidget);
    expect(find.text('Geyser'), findsOneWidget);
    expect(find.text('Report Issue'), findsNothing);
    expect(find.text('Report Issue in Room'), findsOneWidget);
  });

  testWidgets('an empty appliance record says so plainly', (tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    final room = roomWithAmenities()
      ..['roomAmenities'] = <Map<String, String>>[];
    when(() => repo.myRoomDetails()).thenAnswer((_) async => room);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('No appliance recorded for this room.'), findsOneWidget);
  });
}

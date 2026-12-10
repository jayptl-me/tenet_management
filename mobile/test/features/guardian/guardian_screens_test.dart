import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/guardian_notices_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_attendance_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class MockGuardianRepository extends Mock implements GuardianRepository {}

class StubGuardianAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  StubGuardianAuthNotifier(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => null;

  @override
  Future<void> logout() async {}
}

const _guardianAuthState = AuthState(
  user: AppUser(
    id: 'g-1',
    name: 'Meera Kapoor',
    email: 'meera@example.com',
    phone: '+919811223344',
    role: AppRole.guardian,
    isActive: true,
  ),
  isLoading: false,
);

Widget _wrapGuardian({
  required Widget home,
  required MockGuardianRepository repo,
}) {
  final router = GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/', builder: (_, __) => home),
      GoRoute(
        path: '/guardian/attendance',
        builder: (_, __) => const Scaffold(body: Text('Attendance Route')),
      ),
      GoRoute(
        path: '/guardian/notices',
        builder: (_, __) => const Scaffold(body: Text('Notices Route')),
      ),
      GoRoute(
        path: '/guardian/profile',
        builder: (_, __) => const Scaffold(body: Text('Profile Route')),
      ),
      GoRoute(
        path: '/login',
        builder: (_, __) => const Scaffold(body: Text('Login Route')),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      guardianRepositoryProvider.overrideWithValue(repo),
      authProvider.overrideWith((_) => StubGuardianAuthNotifier(_guardianAuthState)),
    ],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  late MockGuardianRepository mockRepo;

  setUp(() {
    mockRepo = MockGuardianRepository();
  });

  group('GuardianWardScreen', () {
    testWidgets('renders ward details and fee summary when ward is linked', (tester) async {
      when(() => mockRepo.ward()).thenAnswer(
        (_) async => {
          'relation': 'mother',
          'phone': '+919811223344',
          'tenant': {
            'bedId': 'A',
            'isActive': true,
            'moveInDate': '2026-01-15T00:00:00.000Z',
            'user': {'name': 'Riya Kapoor', 'phone': '+919876500001'},
            'room': {
              'roomNumber': '204',
              'floor': {'label': '2nd Floor'},
            },
          },
          'duesSummary': {
            'isClear': false,
            'totalDue': 8500,
            'unpaidCount': 1,
            'latestMonth': '2026-05',
          },
        },
      );

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianWardScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('Signed in as Meera Kapoor'), findsOneWidget);
      expect(find.text('Riya Kapoor'), findsOneWidget);
      expect(find.text('Room 204 · Bed A'), findsOneWidget);
      expect(find.text('Fee & Rent Status'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('Pending'),
        ),
        findsOneWidget,
      );
      expect(find.text('1 invoice'), findsOneWidget);
    });

    testWidgets('renders empty state when API returns 404 (no linked ward)', (tester) async {
      when(() => mockRepo.ward()).thenThrow(
        ApiException(message: 'Not found', statusCode: 404),
      );

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianWardScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('No ward linked to this account'), findsOneWidget);
    });
  });

  group('GuardianAttendanceScreen', () {
    testWidgets('renders grouped attendance records and filters by status', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      when(
        () => mockRepo.wardAttendance(
          limit: any(named: 'limit'),
          fromDate: any(named: 'fromDate'),
          toDate: any(named: 'toDate'),
        ),
      ).thenAnswer(
        (_) async => [
          {
            'date': '2026-05-10',
            'status': 'present',
            'checkInTime': '2026-05-10T08:00:00.000Z',
            'checkOutTime': '2026-05-10T21:00:00.000Z',
          },
          {
            'date': '2026-05-09',
            'status': 'absent',
          },
        ],
      );

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianAttendanceScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('May 2026'), findsOneWidget);
      expect(find.byType(ListCard), findsNWidgets(2));

      // Filter by 'absent' using the ChoiceChip
      await tester.tap(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('absent'),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(ListCard), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('absent'),
        ),
        findsOneWidget,
      );
    });

    testWidgets('renders empty state when no attendance records exist', (tester) async {
      tester.view.physicalSize = const Size(412, 915);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      when(
        () => mockRepo.wardAttendance(
          limit: any(named: 'limit'),
          fromDate: any(named: 'fromDate'),
          toDate: any(named: 'toDate'),
        ),
      ).thenAnswer((_) async => []);

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianAttendanceScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('No attendance records'), findsOneWidget);
    });
  });

  group('GuardianNoticesScreen', () {
    testWidgets('renders notices list and opens detail dialog on tap', (tester) async {
      when(() => mockRepo.notices()).thenAnswer(
        (_) async => [
          {
            '_id': 'not-1',
            'title': 'Water Tank Cleaning',
            'content': 'Water supply paused from 10 AM to 12 PM.',
            'pinned': true,
            'createdAt': '2026-05-11T06:00:00.000Z',
          },
        ],
      );

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianNoticesScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('Water Tank Cleaning'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(StatusChip),
          matching: find.text('Pinned'),
        ),
        findsOneWidget,
      );

      await tester.tap(find.text('Water Tank Cleaning'));
      await tester.pumpAndSettle();

      expect(find.byType(AlertDialog), findsOneWidget);
      expect(find.text('Close'), findsOneWidget);
    });

    testWidgets('renders empty state when no notices exist', (tester) async {
      when(() => mockRepo.notices()).thenAnswer((_) async => []);

      await tester.pumpWidget(
        _wrapGuardian(home: const GuardianNoticesScreen(), repo: mockRepo),
      );
      await tester.pumpAndSettle();

      expect(find.text('No notices for your ward'), findsOneWidget);
    });
  });
}

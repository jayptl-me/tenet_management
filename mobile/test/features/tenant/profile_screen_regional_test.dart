import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/config/regional_profile.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/profile_screen.dart';

class _MockTenantRepository extends Mock implements TenantRepository {}

class _TestAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _TestAuthNotifier(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {}
}

class _TestAppFeaturesNotifier extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _TestAppFeaturesNotifier(AppFeatures features)
      : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

Widget _buildProfileApp({
  required _MockTenantRepository repo,
  required RegionalProfile regional,
}) {
  return ProviderScope(
    overrides: [
      tenantRepositoryProvider.overrideWithValue(repo),
      authProvider.overrideWith(
        (_) => _TestAuthNotifier(
          const AuthState(
            user: AppUser(
              id: 'u-1',
              name: 'Jordan Lee',
              email: 'jordan@missionloft.test',
              phone: '+14155550199',
              role: AppRole.tenant,
              isActive: true,
              tenantId: 'tenant-us-1',
            ),
            isLoading: false,
          ),
        ),
      ),
      appFeaturesProvider.overrideWith(
        (_) => _TestAppFeaturesNotifier(AppFeatures(regional: regional)),
      ),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      home: const Scaffold(body: TenantProfileScreen()),
    ),
  );
}

Map<String, dynamic> _profilePayload({required String idType}) => {
      'user': {
        'name': 'Jordan Lee',
        'email': 'jordan@missionloft.test',
        'phone': '+14155550199',
      },
      'room': {
        'roomNumber': '204',
        'floor': {'label': 'Floor 2'},
      },
      'bedId': 'A',
      'documents': {
        'idType': idType,
        'idAvailable': true,
        'idNumberMasked': '****-1234',
        'photoAvailable': true,
        'isVerified': false,
      },
    };

void main() {
  late _MockTenantRepository repo;

  setUp(() {
    repo = _MockTenantRepository();
    when(() => repo.identityConsentState()).thenAnswer(
      (_) async => const IdentityConsentState(
        version: 'v1',
        text: '',
        needsConsent: true,
      ),
    );
  });

  tearDown(() {
    RegionalProfile.active = RegionalProfile.defaultProfile;
  });

  group('TenantProfileScreen regional contract', () {
    for (final entry in <String, String>{
      'national_id': 'National ID',
      'residence_permit': 'Residence Permit',
      'ssn_last4': 'SSN (Last 4)',
    }.entries) {
      testWidgets(
        'renders "${entry.value}" instead of "Masked Aadhaar Card" for ${entry.key}',
        (tester) async {
          tester.view.physicalSize = const Size(1200, 2400);
          tester.view.devicePixelRatio = 1.0;
          addTearDown(tester.view.reset);

          when(() => repo.tenantProfile('tenant-us-1')).thenAnswer(
            (_) async => _profilePayload(idType: entry.key),
          );

          final usProfile = RegionalProfile.fromJson({
            'preset': 'US',
            'allowedIdentityDocTypes': [
              'driving_license',
              'passport',
              'national_id',
              'residence_permit',
              'ssn_last4',
            ],
            'defaultIdentityDocType': 'driving_license',
          });

          await tester.pumpWidget(
            _buildProfileApp(repo: repo, regional: usProfile),
          );
          await tester.pumpAndSettle();

          expect(find.text(entry.value), findsOneWidget);
          expect(find.text('Masked Aadhaar Card'), findsNothing);
        },
      );
    }

    testWidgets(
      'non-India profile without aadhaar hides UIDAI advisory and renders regional statutoryNote',
      (tester) async {
        tester.view.physicalSize = const Size(1200, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.reset);

        when(() => repo.tenantProfile('tenant-us-1')).thenAnswer(
          (_) async => _profilePayload(idType: 'ssn_last4'),
        );

        final usProfile = RegionalProfile.fromJson({
          'preset': 'US',
          'allowedIdentityDocTypes': ['driving_license', 'passport', 'ssn_last4'],
          'defaultIdentityDocType': 'driving_license',
          'localAuthority': {
            'label': 'Local Authority',
            'authorityName': 'San Francisco Rent Board',
            'statutoryNote': 'Resident Registration & Verification Record',
          },
        });

        await tester.pumpWidget(
          _buildProfileApp(repo: repo, regional: usProfile),
        );
        await tester.pumpAndSettle();

        expect(
          find.text('Resident Registration & Verification Record'),
          findsOneWidget,
        );
        expect(find.textContaining('Section 223'), findsNothing);
        expect(find.textContaining('Bharatiya Nyaya Sanhita'), findsNothing);

        // Open the ID upload configuration sheet via the edit button next to SSN (Last 4).
        await tester.tap(find.byTooltip('Replace SSN (Last 4)'));
        await tester.pumpAndSettle();

        expect(find.text('Government Photo ID'), findsOneWidget);
        expect(find.textContaining('UIDAI Advisory'), findsNothing);
        expect(
          find.text('Resident Registration & Verification Record'),
          findsAtLeastNWidgets(1),
        );
      },
    );

    testWidgets(
      'India profile with aadhaar shows UIDAI advisory and IN statutoryNote',
      (tester) async {
        tester.view.physicalSize = const Size(1200, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.reset);

        when(() => repo.tenantProfile('tenant-us-1')).thenAnswer(
          (_) async => _profilePayload(idType: 'aadhaar'),
        );

        final inProfile = RegionalProfile.fromPreset('IN');

        await tester.pumpWidget(
          _buildProfileApp(repo: repo, regional: inProfile),
        );
        await tester.pumpAndSettle();

        expect(
          find.text(inProfile.localAuthority.statutoryNote),
          findsOneWidget,
        );

        await tester.tap(find.byTooltip('Replace Masked Aadhaar Card'));
        await tester.pumpAndSettle();

        expect(find.text('Government Photo ID'), findsOneWidget);
        expect(find.textContaining('UIDAI Advisory'), findsOneWidget);
      },
    );
  });
}

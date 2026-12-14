import 'dart:async';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/widgets/toast.dart';
import 'package:tenet_pg_portal/features/auth/data/auth_repository.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/profile_screen.dart';

class _MockTenantRepository extends Mock implements TenantRepository {}

class _MockAuthRepository extends Mock implements AuthRepository {}

class _TestAuthNotifier extends AuthNotifier {
  _TestAuthNotifier(super.repo, this._onEnsureTenantId);

  final Future<String?> Function() _onEnsureTenantId;

  @override
  Future<void> restore() async {
    state = const AuthState(
      user: AppUser(
        id: 'user-1',
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        phone: '9876543210',
        role: AppRole.tenant,
        isActive: true,
        tenantId: 'tenant-1',
      ),
      isLoading: false,
    );
  }

  @override
  Future<String?> ensureTenantId() => _onEnsureTenantId();
}

Map<String, dynamic> _sampleProfile() {
  return {
    '_id': 'tenant-1',
    'isActive': true,
    'bedId': 'B1',
    'monthlyRent': 9500,
    'depositPaid': 15000,
    'moveInDate': '2026-01-10T00:00:00.000Z',
    'user': {
      'name': 'Aarav Sharma',
      'email': 'aarav@example.com',
      'phone': '9876543210',
    },
    'room': {
      'roomNumber': '204',
      'floor': {'label': 'Second Floor'},
    },
    'documents': {
      'idType': 'aadhaar',
      'idAvailable': false,
      'photoAvailable': false,
      'isVerified': false,
    },
  };
}

void main() {
  late _MockTenantRepository repo;
  late _MockAuthRepository authRepo;

  setUp(() {
    repo = _MockTenantRepository();
    authRepo = _MockAuthRepository();
  });

  tearDown(Toast.dismiss);

  Widget buildSubject({
    required AuthNotifier notifier,
    KycDocumentPicker? pickDocument,
  }) {
    return ProviderScope(
      overrides: [
        authProvider.overrideWith((_) => notifier),
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        home: TenantProfileScreen(pickDocument: pickDocument),
      ),
    );
  }

  void configureLargeViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
  }

  test('profile_screen.dart does not import dart:io or call lengthSync()', () {
    final source =
        File('lib/features/tenant/presentation/profile_screen.dart')
            .readAsStringSync();
    expect(source.contains("import 'dart:io';"), isFalse);
    expect(source.contains('lengthSync()'), isFalse);
  });

  testWidgets('renders resident profile details and KYC section',
      (tester) async {
    configureLargeViewport(tester);
    final notifier = _TestAuthNotifier(authRepo, () async => 'tenant-1');
    when(() => repo.tenantProfile('tenant-1'))
        .thenAnswer((_) async => _sampleProfile());

    await tester.pumpWidget(buildSubject(notifier: notifier));
    await tester.pumpAndSettle();

    expect(find.text('My Profile'), findsOneWidget);
    expect(find.text('Aarav Sharma'), findsOneWidget);
    expect(find.text('Room 204 · Bed B1'), findsOneWidget);
    expect(find.text('aarav@example.com'), findsOneWidget);
    expect(find.text('KYC & Verification'), findsOneWidget);
    expect(find.text('Masked Aadhaar Card'), findsOneWidget);
    expect(find.text('Passport Size Photo'), findsOneWidget);
  });

  testWidgets('rejects files larger than 5 MB without calling upload',
      (tester) async {
    configureLargeViewport(tester);
    final notifier = _TestAuthNotifier(authRepo, () async => 'tenant-1');
    when(() => repo.tenantProfile('tenant-1'))
        .thenAnswer((_) async => _sampleProfile());
    when(() => repo.identityConsentState()).thenAnswer(
      (_) async => const IdentityConsentState(
        version: 'v1',
        text: 'Statutory consent notice.',
        needsConsent: false,
      ),
    );

    final oversizedBytes = List<int>.filled(5 * 1024 * 1024 + 1, 1);

    await tester.pumpWidget(
      buildSubject(
        notifier: notifier,
        pickDocument: (source) async => KycPickedFile(
          bytes: oversizedBytes,
          filename: 'huge_id.pdf',
          contentType: 'application/pdf',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Upload Masked Aadhaar Card'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Continue to Select File'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Upload PDF file'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(
      find.text('File is too large. Maximum size is 5 MB.'),
      findsOneWidget,
    );
    verifyNever(() => repo.recordIdentityConsent());
    verifyNever(
      () => repo.uploadKycDocument(
        bytes: any(named: 'bytes'),
        filename: any(named: 'filename'),
        docType: any(named: 'docType'),
        contentType: any(named: 'contentType'),
        idNumberMasked: any(named: 'idNumberMasked'),
      ),
    );
  });

  testWidgets('records consent before uploading KYC document bytes',
      (tester) async {
    configureLargeViewport(tester);
    final notifier = _TestAuthNotifier(authRepo, () async => 'tenant-1');
    final callOrder = <String>[];

    when(() => repo.tenantProfile('tenant-1'))
        .thenAnswer((_) async => _sampleProfile());
    when(() => repo.identityConsentState()).thenAnswer(
      (_) async => const IdentityConsentState(
        version: 'v2',
        text: 'Server statutory consent text.',
        needsConsent: true,
      ),
    );
    when(() => repo.recordIdentityConsent()).thenAnswer((_) async {
      callOrder.add('consent');
      return const IdentityConsentState(
        version: 'v2',
        text: 'Server statutory consent text.',
        needsConsent: false,
      );
    });
    when(
      () => repo.uploadKycDocument(
        bytes: any(named: 'bytes'),
        filename: any(named: 'filename'),
        docType: any(named: 'docType'),
        contentType: any(named: 'contentType'),
        idNumberMasked: any(named: 'idNumberMasked'),
      ),
    ).thenAnswer((_) async {
      callOrder.add('upload');
      return 'https://cdn.example/kyc/aadhaar.pdf';
    });

    KycDocumentSource? chosenSource;
    const pdfBytes = <int>[0x25, 0x50, 0x44, 0x46];

    await tester.pumpWidget(
      buildSubject(
        notifier: notifier,
        pickDocument: (source) async {
          chosenSource = source;
          return const KycPickedFile(
            bytes: pdfBytes,
            filename: 'masked_aadhaar.pdf',
            contentType: 'application/pdf',
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Upload Masked Aadhaar Card'));
    await tester.pumpAndSettle();

    expect(find.text('Server statutory consent text.'), findsOneWidget);

    await tester.enterText(
      find.widgetWithText(TextField, 'Masked Aadhaar Number (XXXX-XXXX-1234)'),
      'XXXX-XXXX-4321',
    );
    await tester.tap(find.byType(Checkbox));
    await tester.pump();

    await tester.tap(find.text('Continue to Select File'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Upload PDF file'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(chosenSource, KycDocumentSource.pdfFile);
    expect(callOrder, ['consent', 'upload']);
    verify(
      () => repo.uploadKycDocument(
        bytes: pdfBytes,
        filename: 'masked_aadhaar.pdf',
        docType: 'aadhaar',
        contentType: 'application/pdf',
        idNumberMasked: 'XXXX-XXXX-4321',
      ),
    ).called(1);
    expect(
      find.text('Uploaded. Pending verification by the PG office.'),
      findsOneWidget,
    );
  });

  testWidgets(
      'disposing TenantProfileScreen while ensureTenantId is pending does not throw',
      (tester) async {
    final tenantIdCompleter = Completer<String?>();
    final notifier = _TestAuthNotifier(
      authRepo,
      () => tenantIdCompleter.future,
    );

    await tester.pumpWidget(buildSubject(notifier: notifier));
    await tester.pump();

    // Dispose screen before ensureTenantId resolves.
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authProvider.overrideWith((_) => notifier),
          tenantRepositoryProvider.overrideWithValue(repo),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const SizedBox.shrink(),
        ),
      ),
    );

    tenantIdCompleter.complete('tenant-1');
    await tester.pump();

    expect(tester.takeException(), isNull);
    verifyNever(() => repo.tenantProfile(any()));
  });

  testWidgets(
      'disposing TenantProfileScreen while recordIdentityConsent is pending does not throw or upload',
      (tester) async {
    configureLargeViewport(tester);
    final notifier = _TestAuthNotifier(authRepo, () async => 'tenant-1');
    final consentCompleter = Completer<IdentityConsentState>();

    when(() => repo.tenantProfile('tenant-1'))
        .thenAnswer((_) async => _sampleProfile());
    when(() => repo.identityConsentState()).thenAnswer(
      (_) async => const IdentityConsentState(
        version: 'v2',
        text: 'Server statutory consent text.',
        needsConsent: true,
      ),
    );
    when(() => repo.recordIdentityConsent())
        .thenAnswer((_) => consentCompleter.future);

    await tester.pumpWidget(
      buildSubject(
        notifier: notifier,
        pickDocument: (source) async => const KycPickedFile(
          bytes: [1, 2, 3, 4],
          filename: 'id.pdf',
          contentType: 'application/pdf',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Upload Masked Aadhaar Card'));
    await tester.pumpAndSettle();

    await tester.tap(find.byType(Checkbox));
    await tester.pump();

    await tester.tap(find.text('Continue to Select File'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Upload PDF file'));
    await tester.pump();

    // Dispose screen while recordIdentityConsent() is still in flight.
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authProvider.overrideWith((_) => notifier),
          tenantRepositoryProvider.overrideWithValue(repo),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const SizedBox.shrink(),
        ),
      ),
    );

    consentCompleter.complete(
      const IdentityConsentState(
        version: 'v2',
        text: 'Server statutory consent text.',
        needsConsent: false,
      ),
    );
    await tester.pump();

    expect(tester.takeException(), isNull);
    verifyNever(
      () => repo.uploadKycDocument(
        bytes: any(named: 'bytes'),
        filename: any(named: 'filename'),
        docType: any(named: 'docType'),
        contentType: any(named: 'contentType'),
        idNumberMasked: any(named: 'idNumberMasked'),
      ),
    );
  });
}

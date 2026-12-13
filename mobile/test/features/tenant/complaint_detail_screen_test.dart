import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
// ignore: depend_on_referenced_packages
import 'package:image_picker_platform_interface/image_picker_platform_interface.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/complaint_detail_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class _PendingBytesXFile extends XFile {
  _PendingBytesXFile(this._bytesCompleter, this.onReadBytes)
      : super('photo.jpg', name: 'photo.jpg', mimeType: 'image/jpeg');

  final Completer<Uint8List> _bytesCompleter;
  final VoidCallback onReadBytes;

  @override
  Future<Uint8List> readAsBytes() {
    onReadBytes();
    return _bytesCompleter.future;
  }
}

class _FakeImagePickerPlatform extends ImagePickerPlatform {
  _FakeImagePickerPlatform(this.file);

  final XFile? file;

  @override
  Future<XFile?> getImageFromSource({
    required ImageSource source,
    ImagePickerOptions options = const ImagePickerOptions(),
  }) async {
    return file;
  }
}

void main() {
  late MockTenantRepository repo;
  late ImagePickerPlatform originalPicker;

  setUp(() {
    repo = MockTenantRepository();
    originalPicker = ImagePickerPlatform.instance;
  });

  tearDown(() {
    ImagePickerPlatform.instance = originalPicker;
  });

  Widget buildApp({String complaintId = 'cmp-1'}) {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: MaterialApp(
        home: TenantComplaintDetailScreen(complaintId: complaintId),
      ),
    );
  }

  Map<String, dynamic> sampleComplaint({
    String status = 'open',
    List<String> photos = const [],
    String? adminNotes,
  }) {
    return {
      'id': 'cmp-1',
      'title': 'Leaking tap in washroom',
      'status': status,
      'category': 'plumbing',
      'priority': 'high',
      'room': {'roomNumber': '204'},
      'description': 'Cold water tap drips continuously.',
      'createdAt': '2026-11-10T09:00:00Z',
      'updatedAt': '2026-11-11T12:00:00Z',
      'photos': photos,
      if (adminNotes != null) 'adminNotes': adminNotes,
    };
  }

  testWidgets('exits cleanly when disposed while picked.readAsBytes is pending',
      (tester) async {
    final bytesCompleter = Completer<Uint8List>();
    var readBytesCalled = false;
    ImagePickerPlatform.instance = _FakeImagePickerPlatform(
      _PendingBytesXFile(bytesCompleter, () => readBytesCalled = true),
    );

    when(() => repo.complaintDetail('cmp-1'))
        .thenAnswer((_) async => sampleComplaint());
    when(
      () => repo.uploadComplaintPhoto(
        filename: any(named: 'filename'),
        bytes: any(named: 'bytes'),
        contentType: any(named: 'contentType'),
      ),
    ).thenAnswer((_) async => 'https://example.com/photo.jpg');
    when(() => repo.appendComplaintPhotos(any(), any()))
        .thenAnswer((_) async {});

    final showScreen = ValueNotifier<bool>(true);
    addTearDown(showScreen.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantRepositoryProvider.overrideWithValue(repo),
        ],
        child: MaterialApp(
          home: ValueListenableBuilder<bool>(
            valueListenable: showScreen,
            builder: (_, visible, __) => visible
                ? const TenantComplaintDetailScreen(complaintId: 'cmp-1')
                : const Scaffold(body: Text('Other screen')),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Attach'));
    await tester.pump();
    expect(readBytesCalled, isTrue);

    // Dispose the screen before readAsBytes completes.
    showScreen.value = false;
    await tester.pumpAndSettle();

    bytesCompleter.complete(Uint8List.fromList([1, 2, 3, 4]));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    verifyNever(
      () => repo.uploadComplaintPhoto(
        filename: any(named: 'filename'),
        bytes: any(named: 'bytes'),
        contentType: any(named: 'contentType'),
      ),
    );
  });

  testWidgets('uploads and appends picked photo when still mounted',
      (tester) async {
    final bytesCompleter = Completer<Uint8List>()
      ..complete(Uint8List.fromList([1, 2, 3, 4]));
    ImagePickerPlatform.instance = _FakeImagePickerPlatform(
      _PendingBytesXFile(bytesCompleter, () {}),
    );

    when(() => repo.complaintDetail('cmp-1'))
        .thenAnswer((_) async => sampleComplaint());
    when(
      () => repo.uploadComplaintPhoto(
        filename: 'photo.jpg',
        bytes: any(named: 'bytes'),
        contentType: 'image/jpeg',
      ),
    ).thenAnswer((_) async => 'https://example.com/photo.jpg');
    when(() => repo.appendComplaintPhotos(
            'cmp-1', ['https://example.com/photo.jpg']))
        .thenAnswer((_) async {});

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Attach'));
    await tester.pumpAndSettle();

    verify(
      () => repo.uploadComplaintPhoto(
        filename: 'photo.jpg',
        bytes: any(named: 'bytes'),
        contentType: 'image/jpeg',
      ),
    ).called(1);
    verify(
      () => repo.appendComplaintPhotos(
        'cmp-1',
        ['https://example.com/photo.jpg'],
      ),
    ).called(1);
  });

  testWidgets('renders complaint details, room, description, and admin notes',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    when(() => repo.complaintDetail('cmp-1')).thenAnswer(
      (_) async => sampleComplaint(
        status: 'in_progress',
        adminNotes: 'Plumber scheduled for tomorrow morning.',
      ),
    );

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(find.text('Leaking tap in washroom'), findsOneWidget);
    expect(find.text('Plumbing'), findsOneWidget);
    expect(find.text('High'), findsOneWidget);
    expect(find.text('204'), findsOneWidget);
    expect(find.text('Cold water tap drips continuously.'), findsOneWidget);
    expect(
      find.text('Plumber scheduled for tomorrow morning.'),
      findsOneWidget,
    );
    expect(find.text('No photos attached yet.'), findsOneWidget);
  });

  testWidgets('shows error banner on failure and reloads on Retry',
      (tester) async {
    var calls = 0;
    when(() => repo.complaintDetail('cmp-1')).thenAnswer((_) async {
      calls++;
      if (calls == 1) throw Exception('Network down');
      return sampleComplaint();
    });

    await tester.pumpWidget(buildApp());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsNothing);
    expect(find.text('Leaking tap in washroom'), findsOneWidget);
  });

  testWidgets('shows Complaint not found error banner when detail is null',
      (tester) async {
    when(() => repo.complaintDetail('cmp-404')).thenAnswer((_) async => null);

    await tester.pumpWidget(buildApp(complaintId: 'cmp-404'));
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(find.text('Complaint not found.'), findsOneWidget);
  });
}

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/widgets/toast.dart';
import 'package:tenet_pg_portal/features/shared/widgets/notice_detail_dialog.dart';

void main() {
  setUp(Toast.dismiss);
  tearDown(Toast.dismiss);

  Widget buildHost(Map<String, dynamic> notice) {
    return MaterialApp(
      theme: AppTheme.light(),
      home: Scaffold(
        body: Builder(
          builder: (context) => Center(
            child: ElevatedButton(
              onPressed: () => showNoticeDetailDialog(context, notice),
              child: const Text('Open notice'),
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('renders title, posted date, content, and closes on Close',
      (tester) async {
    await tester.pumpWidget(
      buildHost({
        'title': 'Water maintenance',
        'content': 'Supply will pause from 2 PM to 4 PM.',
        'createdAt': '2026-04-12T10:00:00.000Z',
      }),
    );

    await tester.tap(find.text('Open notice'));
    await tester.pumpAndSettle();

    expect(find.text('Water maintenance'), findsOneWidget);
    expect(find.text('Posted: 12 Apr 2026'), findsOneWidget);
    expect(find.text('Supply will pause from 2 PM to 4 PM.'), findsOneWidget);
    expect(find.text('Copy'), findsOneWidget);
    expect(find.text('Close'), findsOneWidget);

    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();

    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('falls back to body and default copy when fields are missing',
      (tester) async {
    await tester.pumpWidget(
      buildHost({
        'body': 'Fallback body copy.',
      }),
    );

    await tester.tap(find.text('Open notice'));
    await tester.pumpAndSettle();

    expect(find.text('Notice'), findsOneWidget);
    expect(find.textContaining('Posted:'), findsNothing);
    expect(find.text('Fallback body copy.'), findsOneWidget);

    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();

    await tester.pumpWidget(buildHost({}));
    await tester.tap(find.text('Open notice'));
    await tester.pumpAndSettle();

    expect(find.text('Notice'), findsOneWidget);
    expect(find.text('No content provided.'), findsOneWidget);
  });

  testWidgets('Copy writes notice to clipboard, closes dialog, and shows toast',
      (tester) async {
    String? copiedText;
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') {
        final args = call.arguments as Map<dynamic, dynamic>;
        copiedText = args['text'] as String?;
      }
      return null;
    });
    addTearDown(() {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null);
    });

    await tester.pumpWidget(
      buildHost({
        'title': 'Gate hours',
        'content': 'Main gate closes at 10 PM.',
      }),
    );

    await tester.tap(find.text('Open notice'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Copy'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    expect(copiedText, 'Gate hours\n\nMain gate closes at 10 PM.');
    expect(find.byType(AlertDialog), findsNothing);
    expect(find.text('Notice copied to clipboard'), findsOneWidget);
  });
}

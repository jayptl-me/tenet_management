import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/network/open_bytes.dart';
import 'package:tenet_pg_portal/core/network/open_bytes_web_stub.dart'
    if (dart.library.js_interop) 'package:tenet_pg_portal/core/network/open_bytes_web.dart';

void main() {
  group('open_bytes', () {
    test('openBytesOnWeb throws UnsupportedError on VM', () {
      expect(
        () => openBytesOnWeb(
          bytes: const [0x25, 0x50, 0x44, 0x46],
          fileName: 'invoice-1.pdf',
        ),
        throwsUnsupportedError,
      );
    });

    test('openOrSaveBytes compiles cleanly with expected signature', () {
      const Future<String> Function({
        required List<int> bytes,
        required String fileName,
      }) fn = openOrSaveBytes;
      expect(fn, isNotNull);
    });

    test('launchExternalUri returns false for invalid URI', () async {
      final launched = await launchExternalUri('::not a valid uri::');
      expect(launched, isFalse);
    });
  });
}

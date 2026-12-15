import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';

class _MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late _MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late List<RequestOptions> capturedRequests;

  setUp(() {
    mockStorage = _MockTokenStorage();
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'valid_token');
    apiClient = ApiClient(storage: mockStorage);
    capturedRequests = <RequestOptions>[];
    apiClient.dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          capturedRequests.add(options);
          handler.resolve(
            Response<dynamic>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'success': true,
                'data': {'url': 'https://cdn.tenet.test/doc.pdf'},
              },
            ),
          );
        },
      ),
    );
  });

  group('ApiClient.postMultipartBytes', () {
    test('sends in-memory file bytes, content type, and optional form fields',
        () async {
      final payload = <int>[0x25, 0x50, 0x44, 0x46, 0x2D];
      final data = await apiClient.postMultipartBytes(
        'tenants/me/documents',
        fieldName: 'file',
        filename: 'aadhaar.pdf',
        bytes: payload,
        contentType: 'application/pdf',
        fields: const {
          'docType': 'aadhaar',
          'idNumberMasked': 'XXXX-XXXX-1234',
        },
      );

      expect(data, isA<Map<dynamic, dynamic>>());
      expect((data as Map)['url'], 'https://cdn.tenet.test/doc.pdf');
      expect(capturedRequests, hasLength(1));

      final request = capturedRequests.single;
      expect(request.method, 'POST');
      expect(request.path, '/tenants/me/documents');
      expect(request.data, isA<FormData>());

      final formData = request.data as FormData;
      expect(formData.files, hasLength(1));
      final fileEntry = formData.files.single;
      expect(fileEntry.key, 'file');
      expect(fileEntry.value.filename, 'aadhaar.pdf');
      expect(fileEntry.value.length, payload.length);
      expect(fileEntry.value.contentType?.mimeType, 'application/pdf');

      final fieldsMap = Map<String, String>.fromEntries(formData.fields);
      expect(fieldsMap, {
        'docType': 'aadhaar',
        'idNumberMasked': 'XXXX-XXXX-1234',
      });
    });

    test('omits form fields when fields parameter is not provided', () async {
      final payload = <int>[1, 2, 3, 4];
      await apiClient.postMultipartBytes(
        'complaints/upload-photo',
        fieldName: 'file',
        filename: 'leak.jpg',
        bytes: payload,
        contentType: 'image/jpeg',
      );

      expect(capturedRequests, hasLength(1));
      final formData = capturedRequests.single.data as FormData;
      expect(formData.fields, isEmpty);
      expect(formData.files, hasLength(1));
      expect(formData.files.single.value.filename, 'leak.jpg');
      expect(formData.files.single.value.contentType?.mimeType, 'image/jpeg');
    });
  });
}

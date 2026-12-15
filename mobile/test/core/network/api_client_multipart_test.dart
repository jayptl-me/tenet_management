import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';

class _MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late _MockTokenStorage mockStorage;
  late ApiClient apiClient;

  setUp(() {
    mockStorage = _MockTokenStorage();
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'test_token');
    apiClient = ApiClient(storage: mockStorage);
  });

  group('ApiClient.postMultipartBytes', () {
    test('sends multipart file bytes along with form fields', () async {
      RequestOptions? captured;
      apiClient.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            captured = options;
            handler.resolve(
              Response<Map<String, dynamic>>(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': {'url': 'https://cdn.example/kyc/doc.pdf'},
                },
              ),
            );
          },
        ),
      );

      final bytes = Uint8List.fromList([0x25, 0x50, 0x44, 0x46]);
      final result = await apiClient.postMultipartBytes(
        'tenants/me/documents',
        fieldName: 'file',
        filename: 'aadhaar.pdf',
        bytes: bytes,
        contentType: 'application/pdf',
        fields: const {
          'docType': 'aadhaar',
          'idNumberMasked': 'XXXX-XXXX-1234',
        },
      );

      expect(result, {'url': 'https://cdn.example/kyc/doc.pdf'});
      expect(captured, isNotNull);
      expect(captured!.path, '/tenants/me/documents');
      expect(captured!.data, isA<FormData>());

      final formData = captured!.data as FormData;
      expect(formData.files, hasLength(1));
      expect(formData.files.single.key, 'file');
      expect(formData.files.single.value.filename, 'aadhaar.pdf');
      expect(formData.files.single.value.length, bytes.length);
      expect(
        formData.files.single.value.contentType?.mimeType,
        'application/pdf',
      );

      final fieldMap = {
        for (final entry in formData.fields) entry.key: entry.value,
      };
      expect(fieldMap, {
        'docType': 'aadhaar',
        'idNumberMasked': 'XXXX-XXXX-1234',
      });
    });

    test('omits form fields when fields parameter is null', () async {
      RequestOptions? captured;
      apiClient.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            captured = options;
            handler.resolve(
              Response<Map<String, dynamic>>(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'success': true,
                  'data': {'url': 'https://cdn.example/complaints/p.jpg'},
                },
              ),
            );
          },
        ),
      );

      final result = await apiClient.postMultipartBytes(
        'complaints/upload-photo',
        fieldName: 'file',
        filename: 'photo.jpg',
        bytes: const [1, 2, 3],
        contentType: 'image/jpeg',
      );

      expect(result, {'url': 'https://cdn.example/complaints/p.jpg'});
      final formData = captured!.data as FormData;
      expect(formData.fields, isEmpty);
      expect(formData.files.single.value.contentType?.mimeType, 'image/jpeg');
    });
  });
}

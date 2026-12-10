import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';

class MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  late MockTokenStorage mockStorage;
  late ApiClient apiClient;
  late DioAdapter dioAdapter;

  setUp(() {
    mockStorage = MockTokenStorage();
    when(() => mockStorage.readAccessToken())
        .thenAnswer((_) async => 'valid_token');
    apiClient = ApiClient(storage: mockStorage);
    dioAdapter = DioAdapter(dio: apiClient.dio);
  });

  group('ApiClient.postMultipart byte-based uploads', () {
    test('sends MultipartFile from bytes with filename and metadata fields',
        () async {
      FormData? capturedFormData;
      apiClient.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            if (options.data is FormData) {
              capturedFormData = options.data as FormData;
            }
            handler.next(options);
          },
        ),
      );

      final sampleBytes = Uint8List.fromList([0x25, 0x50, 0x44, 0x46, 0x2D]);

      dioAdapter.onPost(
        '/tenants/me/documents',
        (server) => server.reply(200, {
          'success': true,
          'data': {'url': 'https://cdn.example.com/kyc/aadhaar.pdf'},
        }),
        data: Matchers.any,
      );

      final rawData = await apiClient.postMultipart(
        '/tenants/me/documents',
        files: [
          MultipartUploadFile(
            fieldName: 'file',
            bytes: sampleBytes,
            filename: 'aadhaar.pdf',
          ),
        ],
        fields: {
          'docType': 'aadhaar',
          'idNumberMasked': 'XXXX-XXXX-1234',
          'consentGiven': 'true',
        },
      );
      final url = rawData is Map<dynamic, dynamic>
          ? rawData['url']?.toString()
          : null;

      expect(url, 'https://cdn.example.com/kyc/aadhaar.pdf');
      expect(capturedFormData, isNotNull);

      final fileEntries = capturedFormData!.files;
      expect(fileEntries.length, 1);
      expect(fileEntries.first.key, 'file');
      expect(fileEntries.first.value.filename, 'aadhaar.pdf');
      expect(fileEntries.first.value.length, sampleBytes.length);

      final fieldsMap = Map<String, String>.fromEntries(
        capturedFormData!.fields,
      );
      expect(fieldsMap['docType'], 'aadhaar');
      expect(fieldsMap['idNumberMasked'], 'XXXX-XXXX-1234');
      expect(fieldsMap['consentGiven'], 'true');
    });

    test(
        'TenantRepository.uploadKycDocument uploads bytes with docType, idNumberMasked, and consentGiven',
        () async {
      FormData? capturedFormData;
      apiClient.dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            if (options.data is FormData) {
              capturedFormData = options.data as FormData;
            }
            handler.next(options);
          },
        ),
      );

      final imageBytes = Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xE0]);

      dioAdapter.onPost(
        '/tenants/me/documents',
        (server) => server.reply(200, {
          'success': true,
          'data': {'url': 'https://cdn.example.com/kyc/passport.jpg'},
        }),
        data: Matchers.any,
      );

      final repo = TenantRepository(apiClient);
      final url = await repo.uploadKycDocument(
        imageBytes,
        'passport.jpg',
        'passport',
        idNumberMasked: 'A123****',
        consentGiven: true,
      );

      expect(url, 'https://cdn.example.com/kyc/passport.jpg');
      expect(capturedFormData, isNotNull);

      final fileEntry = capturedFormData!.files.single;
      expect(fileEntry.key, 'file');
      expect(fileEntry.value.filename, 'passport.jpg');
      expect(fileEntry.value.length, imageBytes.length);

      final fieldsMap = Map<String, String>.fromEntries(
        capturedFormData!.fields,
      );
      expect(fieldsMap['docType'], 'passport');
      expect(fieldsMap['idNumberMasked'], 'A123****');
      expect(fieldsMap['consentGiven'], 'true');
    });
  });

  group('formatApiError', () {
    test('returns message directly for ApiException', () {
      final error = ApiException(message: 'Invalid UTR', statusCode: 400);
      expect(formatApiError(error), 'Invalid UTR');
    });

    test('strips Exception prefix for standard Exception', () {
      final error = Exception('Network unreachable');
      expect(formatApiError(error), 'Network unreachable');
    });

    test('falls back to toString for non-Exception objects', () {
      expect(formatApiError('Custom failure'), 'Custom failure');
    });
  });
}

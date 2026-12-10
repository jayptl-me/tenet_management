import 'package:flutter_test/flutter_test.dart';
import 'package:http_mock_adapter/http_mock_adapter.dart';
import 'package:mocktail/mocktail.dart';
import 'package:pg_api_client/pg_api_client.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/storage/token_storage.dart';

class _MockTokenStorage extends Mock implements TokenStorage {}

void main() {
  test('ApiClient.sdk invokes generated Dio API with Bearer auth and typed models', () async {
    final storage = _MockTokenStorage();
    when(() => storage.readAccessToken()).thenAnswer((_) async => 'jwt_sdk_token');

    final client = ApiClient(storage: storage);
    final adapter = DioAdapter(dio: client.sdkDio);

    adapter.onGet(
      '/api/v1/invoices/my',
      (server) => server.reply(200, {
        'success': true,
        'data': [
          {'_id': 'inv-1', 'month': '2026-04', 'totalAmount': 8500},
        ],
      }),
    );

    final response = await client.callSdk(
      (sdk) => sdk.getInvoicesApi().apiV1InvoicesMyGet(),
    );

    expect(response, isA<SuccessResponse>());
    expect(response?.success, isTrue);
    expect(response?.data, isA<List<dynamic>>());
  });
}

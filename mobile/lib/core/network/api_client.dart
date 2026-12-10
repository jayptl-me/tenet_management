import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:pg_api_client/pg_api_client.dart';

import '../config/env.dart';
import '../storage/token_storage.dart';
import 'api_exception.dart';

typedef TokenRefresher = Future<String?> Function();

String _apiOrigin(String apiBaseUrl) {
  final trimmed = apiBaseUrl.replaceAll(RegExp(r'/+$'), '');
  if (trimmed.endsWith('/api/v1')) {
    return trimmed.substring(0, trimmed.length - '/api/v1'.length);
  }
  return trimmed;
}

class ApiClient {
  ApiClient({
    required TokenStorage storage,
    TokenRefresher? onRefresh,
  }) : _storage = storage {
    _dio = Dio(
      BaseOptions(
        baseUrl: Env.apiBaseUrl,
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 30),
        headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
      ),
    );

    final authInterceptor = InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await _storage.readAccessToken();
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401 && onRefresh != null) {
          try {
            final newToken = await onRefresh();
            if (newToken != null && newToken.isNotEmpty) {
              final req = error.requestOptions;
              req.headers['Authorization'] = 'Bearer $newToken';
              final clone = await _dio.fetch(req);
              return handler.resolve(clone);
            }
          } catch (_) {
            // fall through
          }
        }
        handler.next(error);
      },
    );

    _dio.interceptors.add(authInterceptor);

    if (kDebugMode) {
      _dio.interceptors.add(
        LogInterceptor(requestBody: true, responseBody: false, error: true),
      );
    }

    // Generated OpenAPI Dio client uses full /api/v1/... paths relative to the server origin.
    _sdkDio = Dio(
      BaseOptions(
        baseUrl: _apiOrigin(Env.apiBaseUrl),
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 30),
        headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
      ),
    );
    _sdkDio.interceptors.add(authInterceptor);
    _sdk = PgApiClient(dio: _sdkDio, interceptors: const []);
  }

  late final Dio _dio;
  late final Dio _sdkDio;
  late final PgApiClient _sdk;
  final TokenStorage _storage;

  Dio get dio => _dio;

  /// Dio instance backing the generated [PgApiClient] (baseUrl without `/api/v1`).
  Dio get sdkDio => _sdkDio;

  /// Generated OpenAPI Dart Dio client preconfigured with Bearer auth and 401 refresh.
  PgApiClient get sdk => _sdk;

  /// Execute a generated SDK call and map [DioException] into [ApiException].
  Future<T?> callSdk<T>(Future<Response<T>> Function(PgApiClient sdk) request) async {
    try {
      final res = await request(_sdk);
      return res.data;
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  String _normalizePath(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return path.startsWith('/') ? path : '/$path';
  }

  Future<T> getJson<T>(
    String path, {
    Map<String, dynamic>? query,
    required T Function(dynamic data) parse,
  }) async {
    try {
      final res = await _dio.get(_normalizePath(path), queryParameters: query);
      return parse(_unwrap(res.data));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<T> postJson<T>(
    String path, {
    Object? body,
    required T Function(dynamic data) parse,
  }) async {
    try {
      final res = await _dio.post(_normalizePath(path), data: body);
      return parse(_unwrap(res.data));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<T> putJson<T>(
    String path, {
    Object? body,
    required T Function(dynamic data) parse,
  }) async {
    try {
      final res = await _dio.put(_normalizePath(path), data: body);
      return parse(_unwrap(res.data));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<T> patchJson<T>(
    String path, {
    Object? body,
    required T Function(dynamic data) parse,
  }) async {
    try {
      final res = await _dio.patch(_normalizePath(path), data: body);
      return parse(_unwrap(res.data));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<void> delete(String path) async {
    try {
      await _dio.delete(_normalizePath(path));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  /// Authenticated multipart upload (e.g. KYC documents).
  /// [files] entries are (fieldName, filePath) pairs read from disk.
  Future<dynamic> postMultipart(
    String path, {
    required List<(String, String)> files,
    Map<String, String>? fields,
  }) async {
    try {
      final formData = FormData();
      for (final (name, filePath) in files) {
        formData.files.add(
          MapEntry(name, await MultipartFile.fromFile(filePath)),
        );
      }
      fields?.forEach((key, value) => formData.fields.add(MapEntry(key, value)));
      final res = await _dio.post(_normalizePath(path), data: formData);
      return _unwrap(res.data);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  /// Authenticated binary download (e.g. invoice PDF). Does not unwrap JSON.
  Future<List<int>> getBytes(
    String path, {
    Map<String, dynamic>? query,
    String accept = 'application/pdf',
  }) async {
    try {
      final res = await _dio.get<List<int>>(
        _normalizePath(path),
        queryParameters: query,
        options: Options(
          responseType: ResponseType.bytes,
          headers: {'Accept': accept},
        ),
      );
      final data = res.data;
      if (data == null) {
        throw ApiException(message: 'Empty file response');
      }
      return data;
    } on DioException catch (e) {
      throw _mapBytesError(e);
    }
  }

  ApiException _mapBytesError(DioException e) {
    final raw = e.response?.data;
    if (raw is List<int>) {
      try {
        final decoded = jsonDecode(utf8.decode(raw));
        if (decoded is Map && decoded['error'] is Map) {
          final err = decoded['error'] as Map;
          return ApiException(
            message: err['message']?.toString() ?? 'Request failed',
            code: err['code']?.toString(),
            statusCode: e.response?.statusCode,
          );
        }
      } catch (_) {
        // fall through
      }
    }
    return _mapError(e);
  }

  dynamic _unwrap(dynamic body) {
    if (body is Map<String, dynamic>) {
      if (body['success'] == false) {
        final err = body['error'];
        if (err is Map) {
          throw ApiException(
            message: err['message']?.toString() ?? 'Request failed',
            code: err['code']?.toString(),
          );
        }
        throw ApiException(message: 'Request failed');
      }
      return body.containsKey('data') ? body['data'] : body;
    }
    return body;
  }

  ApiException _mapError(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      final err = data['error'] as Map;
      return ApiException(
        message: err['message']?.toString() ?? e.message ?? 'Network error',
        code: err['code']?.toString(),
        statusCode: e.response?.statusCode,
      );
    }
    return ApiException(
      message: e.message ?? 'Network error',
      statusCode: e.response?.statusCode,
    );
  }
}

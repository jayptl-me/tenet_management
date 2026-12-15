import 'dart:convert';

import 'package:dio/dio.dart';

import '../config/env.dart';
import '../storage/token_storage.dart';
import 'api_exception.dart';
import 'paginated_response.dart';

typedef TokenRefresher = Future<String?> Function();

const _residentSafeErrorCodes = {
  'INVALID_INPUT',
  'SLOT_DATE_UNREADABLE',
  'VALIDATION_ERROR',
};

String? _safeBackendMessage(Object? value, Object? code) {
  final errorCode = code?.toString() ?? '';
  if (!_residentSafeErrorCodes.contains(errorCode)) return null;
  final message = value?.toString().trim() ?? '';
  if (message.isEmpty || message.length > 180) return null;
  return message;
}

String _statusMessage(int? status, String? backendMessage) {
  switch (status) {
    case 400:
      return backendMessage ??
          'Please check the information you entered and try again.';
    case 401:
      return 'Your session has expired. Please sign in again.';
    case 403:
      return backendMessage ??
          'You do not have permission to perform this action.';
    case 404:
      return backendMessage ?? 'The requested item could not be found.';
    case 409:
      return backendMessage ??
          'This action conflicts with existing information. Refresh and try again.';
    case 422:
      return backendMessage ??
          'Some information is missing or invalid. Please check and try again.';
    case 429:
      return 'Too many attempts. Please wait a moment and try again.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'The server is temporarily unavailable. Please try again shortly.';
    default:
      return backendMessage ??
          'The request could not be completed. Please try again.';
  }
}

String _dioFallbackMessage(DioException e) {
  if (e.type == DioExceptionType.connectionTimeout ||
      e.type == DioExceptionType.sendTimeout ||
      e.type == DioExceptionType.receiveTimeout) {
    return 'The server is taking too long to respond. Please try again.';
  }
  if (e.type == DioExceptionType.connectionError) {
    return 'Cannot reach the server. Check your internet connection and try again.';
  }
  return _statusMessage(e.response?.statusCode, null);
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
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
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
      ),
    );
  }

  late final Dio _dio;
  final TokenStorage _storage;

  Dio get dio => _dio;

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

  /// Fetches a paginated endpoint while preserving top-level `meta`.
  ///
  /// When a route omits `meta` (for example, an empty-floor branch), falls back
  /// to single-page metadata derived from the returned items.
  Future<PaginatedResponse<T>> getPaginatedJson<T>(
    String path, {
    Map<String, dynamic>? query,
    required T Function(dynamic item) parseItem,
  }) async {
    try {
      final res = await _dio.get(_normalizePath(path), queryParameters: query);
      return _unwrapPaginated(res.data, parseItem: parseItem, query: query);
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

  Future<T> deleteJson<T>(
    String path, {
    required T Function(dynamic data) parse,
  }) async {
    try {
      final res = await _dio.delete(_normalizePath(path));
      return parse(_unwrap(res.data));
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  /// Full response body (success/data/meta) for callers that need meta —
  /// `getJson` unwraps `data` only. Additive; existing callers unchanged.
  Future<Map<String, dynamic>> getJsonRaw(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    try {
      final res = await _dio.get(_normalizePath(path), queryParameters: query);
      final body = res.data;
      if (body is Map<String, dynamic>) {
        if (body['success'] == false) {
          _unwrap(body); // throws the mapped ApiException
        }
        return body;
      }
      return {'data': body};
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
      fields
          ?.forEach((key, value) => formData.fields.add(MapEntry(key, value)));
      final res = await _dio.post(_normalizePath(path), data: formData);
      return _unwrap(res.data);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  /// Authenticated multipart upload for in-memory picker bytes.
  Future<dynamic> postMultipartBytes(
    String path, {
    required String fieldName,
    required String filename,
    required List<int> bytes,
    String? contentType,
  }) async {
    try {
      final formData = FormData();
      DioMediaType? mediaType;
      if (contentType != null && contentType.contains('/')) {
        final parts = contentType.split('/');
        mediaType = DioMediaType(parts.first, parts.last);
      }
      formData.files.add(
        MapEntry(
          fieldName,
          MultipartFile.fromBytes(
            bytes,
            filename: filename,
            contentType: mediaType,
          ),
        ),
      );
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
            message: _statusMessage(
              e.response?.statusCode,
              _safeBackendMessage(err['message'], err['code']),
            ),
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

  PaginatedResponse<T> _unwrapPaginated<T>(
    dynamic body, {
    required T Function(dynamic item) parseItem,
    Map<String, dynamic>? query,
  }) {
    final requestedPage = _queryInt(query?['page']) ?? 1;
    final requestedLimit = _queryInt(query?['limit']) ?? 20;

    if (body is Map) {
      final map = Map<String, dynamic>.from(body);
      if (map['success'] == false) {
        final err = map['error'];
        if (err is Map) {
          throw ApiException(
            message: err['message']?.toString() ?? 'Request failed',
            code: err['code']?.toString(),
          );
        }
        throw ApiException(message: 'Request failed');
      }

      final rawData = map['data'];
      final List<dynamic> rawItems;
      if (rawData is List) {
        rawItems = rawData;
      } else if (rawData is Map && rawData['data'] is List) {
        rawItems = rawData['data'] as List;
      } else {
        rawItems = const [];
      }

      final items = rawItems.map(parseItem).toList(growable: false);
      final rawMeta = map['meta'];
      final meta = rawMeta is Map
          ? PaginationMeta.fromJson(
              Map<String, dynamic>.from(rawMeta),
              fallbackCount: items.length,
              fallbackPage: requestedPage,
              fallbackLimit: requestedLimit,
            )
          : PaginationMeta.singlePage(
              items.length,
              page: requestedPage,
              limit: requestedLimit,
            );
      return PaginatedResponse<T>(items: items, meta: meta);
    }

    if (body is List) {
      final items = body.map(parseItem).toList(growable: false);
      return PaginatedResponse<T>.singlePage(
        items,
        page: requestedPage,
        limit: requestedLimit,
      );
    }

    return const PaginatedResponse.empty();
  }

  int? _queryInt(Object? value) {
    if (value is int) return value;
    if (value is num) return value.toInt();
    if (value is String) return int.tryParse(value.trim());
    return null;
  }

  ApiException _mapError(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      final err = data['error'] as Map;
      return ApiException(
        message: _statusMessage(
          e.response?.statusCode,
          _safeBackendMessage(err['message'], err['code']),
        ),
        code: err['code']?.toString(),
        statusCode: e.response?.statusCode,
      );
    }
    return ApiException(
      message: _dioFallbackMessage(e),
      statusCode: e.response?.statusCode,
    );
  }
}

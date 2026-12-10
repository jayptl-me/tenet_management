import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/user.dart';

/// Persists auth tokens + cached user.
/// Uses secure storage on mobile; SharedPreferences on web.
class TokenStorage {
  TokenStorage({FlutterSecureStorage? secureStorage})
      : _secure = secureStorage ?? const FlutterSecureStorage();

  static const _kAccess = 'tenet_access_token';
  static const _kRefresh = 'tenet_refresh_token';
  static const _kUser = 'tenet_user_json';

  final FlutterSecureStorage _secure;

  String? _cachedAccessToken;
  String? _cachedRefreshToken;
  bool _accessLoaded = false;
  bool _refreshLoaded = false;

  Future<void> saveSession(AuthSession session) async {
    await _write(_kAccess, session.tokens.accessToken);
    await _write(_kRefresh, session.tokens.refreshToken);
    await _write(_kUser, jsonEncode(session.user.toJson()));
    _cachedAccessToken = session.tokens.accessToken;
    _cachedRefreshToken = session.tokens.refreshToken;
    _accessLoaded = true;
    _refreshLoaded = true;
  }

  Future<void> saveTokens(AuthTokens tokens) async {
    await _write(_kAccess, tokens.accessToken);
    await _write(_kRefresh, tokens.refreshToken);
    _cachedAccessToken = tokens.accessToken;
    _cachedRefreshToken = tokens.refreshToken;
    _accessLoaded = true;
    _refreshLoaded = true;
  }

  Future<String?> readAccessToken() async {
    if (_accessLoaded) return _cachedAccessToken;
    final value = await _read(_kAccess);
    _cachedAccessToken = value;
    _accessLoaded = true;
    return value;
  }

  Future<String?> readRefreshToken() async {
    if (_refreshLoaded) return _cachedRefreshToken;
    final value = await _read(_kRefresh);
    _cachedRefreshToken = value;
    _refreshLoaded = true;
    return value;
  }

  Future<AppUser?> readUser() async {
    final raw = await _read(_kUser);
    if (raw == null || raw.isEmpty) return null;
    try {
      return AppUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  Future<void> clear() async {
    _cachedAccessToken = null;
    _cachedRefreshToken = null;
    _accessLoaded = true;
    _refreshLoaded = true;

    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_kAccess);
      await prefs.remove(_kRefresh);
      await prefs.remove(_kUser);
    } else {
      await _secure.delete(key: _kAccess);
      await _secure.delete(key: _kRefresh);
      await _secure.delete(key: _kUser);
    }
  }

  Future<void> _write(String key, String value) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(key, value);
    } else {
      await _secure.write(key: key, value: value);
    }
  }

  Future<String?> _read(String key) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getString(key);
    }
    return _secure.read(key: key);
  }
}

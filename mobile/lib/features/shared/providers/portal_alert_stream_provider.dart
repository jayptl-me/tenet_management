import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/user.dart';
import '../../../core/network/api_client.dart';
import '../../auth/providers/auth_provider.dart';
import '../models/portal_alert.dart';

class PortalAlertState {
  const PortalAlertState({
    this.alerts = const [],
    this.dismissedIds = const {},
    this.unreadCount = 0,
    this.status = PortalStreamStatus.disconnected,
    this.isLoading = false,
  });

  final List<PortalAlert> alerts;
  final Set<String> dismissedIds;
  final int unreadCount;
  final PortalStreamStatus status;
  final bool isLoading;

  List<PortalAlert> get visibleAlerts =>
      alerts.where((a) => !dismissedIds.contains(a.id)).toList(growable: false);

  PortalAlertState copyWith({
    List<PortalAlert>? alerts,
    Set<String>? dismissedIds,
    int? unreadCount,
    PortalStreamStatus? status,
    bool? isLoading,
  }) {
    return PortalAlertState(
      alerts: alerts ?? this.alerts,
      dismissedIds: dismissedIds ?? this.dismissedIds,
      unreadCount: unreadCount ?? this.unreadCount,
      status: status ?? this.status,
      isLoading: isLoading ?? this.isLoading,
    );
  }
}

class PortalAlertStreamNotifier extends StateNotifier<PortalAlertState> {
  PortalAlertStreamNotifier({
    required ApiClient api,
    required AppUser? user,
    bool autoStart = true,
  })  : _api = api,
        _user = user,
        super(const PortalAlertState()) {
    if (autoStart && _isEligibleUser) {
      Future.microtask(() async {
        await refresh();
        _connect();
      });
    }
  }

  final ApiClient _api;
  final AppUser? _user;

  CancelToken? _cancelToken;
  StreamSubscription<String>? _lineSubscription;
  Timer? _reconnectTimer;
  int _reconnectAttempt = 0;
  bool _disposed = false;

  // Incremental SSE frame state
  String _currentEvent = 'message';
  final List<String> _currentDataLines = [];

  bool get _isEligibleUser =>
      _user != null &&
      (_user.role == AppRole.tenant || _user.role == AppRole.guardian);

  bool get _isGuardian => _user?.role == AppRole.guardian;

  /// Fetch active prioritized alerts and unread count from `GET /portal/alerts`.
  Future<void> refresh() async {
    if (_disposed || !_isEligibleUser) return;
    state = state.copyWith(isLoading: true);
    try {
      final data = await _api.getJson('portal/alerts', parse: (d) => d);
      if (_disposed) return;
      if (data is Map) {
        final rawAlerts = data['alerts'];
        final parsedAlerts = <PortalAlert>[];
        if (rawAlerts is List) {
          for (final item in rawAlerts) {
            if (item is Map) {
              parsedAlerts.add(
                PortalAlert.fromJson(Map<String, dynamic>.from(item)),
              );
            }
          }
        }
        final unread = (data['unreadCount'] as num?)?.toInt() ?? state.unreadCount;
        state = state.copyWith(
          alerts: parsedAlerts,
          unreadCount: unread,
          isLoading: false,
        );
      } else {
        state = state.copyWith(isLoading: false);
      }
    } catch (_) {
      if (_disposed) return;
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> _connect() async {
    if (_disposed || !_isEligibleUser) return;

    _cleanupStream();
    state = state.copyWith(
      status: _reconnectAttempt == 0
          ? PortalStreamStatus.connecting
          : PortalStreamStatus.reconnecting,
    );

    final cancelToken = CancelToken();
    _cancelToken = cancelToken;

    try {
      final response = await _api.dio.get<ResponseBody>(
        '/sse/portal',
        cancelToken: cancelToken,
        options: Options(
          responseType: ResponseType.stream,
          receiveTimeout: Duration.zero,
          headers: const {
            'Accept': 'text/event-stream',
            'Cache-Control': 'no-cache',
          },
        ),
      );

      if (_disposed || cancelToken.isCancelled) return;

      final body = response.data;
      if (body == null) {
        _scheduleReconnect();
        return;
      }

      _currentEvent = 'message';
      _currentDataLines.clear();

      _lineSubscription = body.stream
          .cast<List<int>>()
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .listen(
            processSseLine,
            onError: (Object _) {
              if (!_disposed && !cancelToken.isCancelled) {
                _scheduleReconnect();
              }
            },
            onDone: () {
              if (!_disposed && !cancelToken.isCancelled) {
                _scheduleReconnect();
              }
            },
            cancelOnError: true,
          );
    } on DioException catch (e) {
      if (_disposed || CancelToken.isCancel(e)) return;
      final statusCode = e.response?.statusCode;
      // Do not retry on explicit auth/role rejection
      if (statusCode == 401 || statusCode == 403) {
        state = state.copyWith(status: PortalStreamStatus.disconnected);
        return;
      }
      _scheduleReconnect();
    } catch (_) {
      if (_disposed) return;
      _scheduleReconnect();
    }
  }

  /// Process a single line from an SSE stream (exposed for unit testing).
  @visibleForTesting
  void processSseLine(String rawLine) {
    if (_disposed) return;
    final line = rawLine.endsWith('\r')
        ? rawLine.substring(0, rawLine.length - 1)
        : rawLine;

    // Empty line dispatches accumulated SSE frame
    if (line.isEmpty) {
      if (_currentDataLines.isNotEmpty) {
        final payload = _currentDataLines.join('\n');
        _handleSseEvent(_currentEvent, payload);
      }
      _currentEvent = 'message';
      _currentDataLines.clear();
      return;
    }

    // Comment line
    if (line.startsWith(':')) return;

    if (line.startsWith('event:')) {
      _currentEvent = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      var value = line.substring(5);
      if (value.startsWith(' ')) value = value.substring(1);
      _currentDataLines.add(value);
    }
  }

  void _handleSseEvent(String eventName, String dataStr) {
    if (_disposed) return;

    if (eventName == 'connected') {
      _reconnectAttempt = 0;
      state = state.copyWith(status: PortalStreamStatus.live);
      return;
    }

    if (eventName == 'ping') {
      if (state.status != PortalStreamStatus.live) {
        state = state.copyWith(status: PortalStreamStatus.live);
      }
      return;
    }

    if (eventName == 'notification_created') {
      Map<String, dynamic>? parsed;
      try {
        final decoded = jsonDecode(dataStr);
        if (decoded is Map) {
          parsed = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {
        return;
      }
      if (parsed == null) return;

      final nextUnread = state.unreadCount + 1;
      final incomingAlert = PortalAlert.fromSseNotification(
        parsed,
        isGuardian: _isGuardian,
      );

      if (incomingAlert != null) {
        final updated = <PortalAlert>[
          incomingAlert,
          ...state.alerts.where((a) => a.id != incomingAlert.id),
        ];
        updated.sort((a, b) => a.priority.compareTo(b.priority));
        final nextDismissed = Set<String>.from(state.dismissedIds)
          ..remove(incomingAlert.id);
        state = state.copyWith(
          alerts: updated,
          dismissedIds: nextDismissed,
          unreadCount: nextUnread,
        );
      } else {
        state = state.copyWith(unreadCount: nextUnread);
      }
    }
  }

  void _scheduleReconnect() {
    if (_disposed || !_isEligibleUser) return;
    _cleanupStream();
    _reconnectTimer?.cancel();

    final seconds = math.min(30, 2 * math.pow(2, _reconnectAttempt).toInt());
    _reconnectAttempt = math.min(_reconnectAttempt + 1, 5);

    state = state.copyWith(status: PortalStreamStatus.reconnecting);
    _reconnectTimer = Timer(Duration(seconds: seconds), () {
      if (!_disposed && _isEligibleUser) {
        _connect();
      }
    });
  }

  void dismissAlert(String alertId) {
    if (_disposed || alertId.isEmpty) return;
    final next = Set<String>.from(state.dismissedIds)..add(alertId);
    state = state.copyWith(dismissedIds: next);
  }

  void decrementUnread([int by = 1]) {
    if (_disposed) return;
    final next = math.max(0, state.unreadCount - by);
    state = state.copyWith(unreadCount: next);
  }

  void clearUnread() {
    if (_disposed) return;
    state = state.copyWith(
      unreadCount: 0,
      alerts: state.alerts.where((a) => a.category != 'emergency').toList(),
    );
  }

  Future<void> markAlertNotificationRead(String notificationId) async {
    if (_disposed || notificationId.isEmpty) return;
    try {
      await _api.patchJson(
        'notifications/$notificationId/read',
        body: const {},
        parse: (_) => null,
      );
    } catch (_) {
      // best-effort
    }
    if (_disposed) return;
    state = state.copyWith(
      unreadCount: math.max(0, state.unreadCount - 1),
      alerts: state.alerts
          .where((a) => a.notificationId != notificationId)
          .toList(),
    );
  }

  void _cleanupStream() {
    _lineSubscription?.cancel();
    _lineSubscription = null;
    if (_cancelToken != null && !_cancelToken!.isCancelled) {
      _cancelToken!.cancel('Reconnecting or disposing portal SSE stream');
    }
    _cancelToken = null;
  }

  @override
  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
    _cleanupStream();
    super.dispose();
  }
}

final portalAlertStreamProvider =
    StateNotifierProvider<PortalAlertStreamNotifier, PortalAlertState>((ref) {
  final api = ref.watch(apiClientProvider);
  final user = ref.watch(authProvider.select((s) => s.user));
  return PortalAlertStreamNotifier(api: api, user: user);
});

import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/motion.dart';

/// The resident app's one message.
///
/// Jay, 4 Dec: every interaction is ours, and opens and closes with our motion.
/// Material's stock grey bar brings its own colours, its own timing and its own
/// idea of where the bottom of a screen is, so no screen shows one any more.
/// A screen asks for a toast and gets our card: the theme's surface and hairline
/// border, the theme's radius and type, on the [Motion] ladder, in the light or
/// dark tones the resident is already reading.
///
/// One at a time: showing a second message replaces the one on screen instead
/// of stacking a pile over the resident's content.
enum ToastType { success, error, info }

class Toast {
  Toast._();

  /// How long a message stays before it leaves on its own: long enough for a
  /// full sentence, short enough not to sit on the content.
  static const visibleFor = Duration(seconds: 3);

  /// The gap under the card: the bottom navigation is 80 tall plus a twelve
  /// point breathe, and the safe area is added on top. That keeps the message
  /// above the bar and above a bottom action button, on every screen.
  static const double bottomGap = 92;

  /// The card itself, so a test can read the surface and border it paints with.
  static const cardKey = ValueKey<String>('toast-card');

  static OverlayEntry? _entry;

  /// Show [message] over whatever is on screen. [type] only tints the dot: the
  /// card keeps one look for success, failure and plain information alike, and
  /// the text keeps the theme's readable contrast in both brightnesses.
  static void show(
    BuildContext context,
    String message, {
    ToastType type = ToastType.info,
  }) {
    final text = message.trim();
    if (text.isEmpty) return;

    // The root overlay, so a message raised from a dialog is still visible
    // after the dialog closes, and never sits under the bottom navigation.
    final overlay = Overlay.maybeOf(context, rootOverlay: true);
    if (overlay == null) return;

    dismiss();

    late final OverlayEntry entry;
    entry = OverlayEntry(
      builder: (context) => _ToastCard(
        message: text,
        type: type,
        onFinished: () => _remove(entry),
      ),
    );
    _entry = entry;
    overlay.insert(entry);
  }

  /// Take the message down now, without waiting for it to be read.
  static void dismiss() {
    final entry = _entry;
    if (entry == null) return;
    _entry = null;
    if (entry.mounted) entry.remove();
  }

  static void _remove(OverlayEntry entry) {
    if (_entry == entry) _entry = null;
    if (entry.mounted) entry.remove();
  }
}

class _ToastCard extends StatefulWidget {
  const _ToastCard({
    required this.message,
    required this.type,
    required this.onFinished,
  });

  final String message;
  final ToastType type;

  /// Called once, when the card has finished leaving, so the overlay can drop
  /// it. It is never called while the card is still readable.
  final VoidCallback onFinished;

  @override
  State<_ToastCard> createState() => _ToastCardState();
}

class _ToastCardState extends State<_ToastCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: Motion.surface,
    reverseDuration: Motion.exit,
  );
  late final CurvedAnimation _enter = CurvedAnimation(
    parent: _controller,
    curve: MotionCurves.outSoft,
    reverseCurve: MotionCurves.inSoft,
  );

  /// A short rise from below, a move only: nothing about the page reflows.
  late final Animation<Offset> _rise = Tween<Offset>(
    begin: const Offset(0, .5),
    end: Offset.zero,
  ).animate(_enter);

  Timer? _timer;
  bool _started = false;
  bool _leaving = false;
  bool _finished = false;

  @override
  void initState() {
    super.initState();
    _controller.addStatusListener(_statusChanged);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (Motion.reduced(context)) {
      // The still frame: already in its final place, nothing to watch.
      _controller.value = 1;
    } else {
      _controller.forward();
    }
    _timer = Timer(Toast.visibleFor, _leave);
  }

  void _statusChanged(AnimationStatus status) {
    if (status == AnimationStatus.dismissed && _leaving) _finish();
  }

  void _leave() {
    if (_leaving || !mounted) return;
    _leaving = true;
    _timer?.cancel();
    if (Motion.reduced(context)) {
      _finish();
      return;
    }
    _controller.reverse();
  }

  void _finish() {
    if (_finished) return;
    _finished = true;
    widget.onFinished();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _enter.dispose();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tokens = AppTheme.tokensOf(context);
    final card = _card(context, tokens);

    return Positioned(
      left: 16,
      right: 16,
      bottom: MediaQuery.viewPaddingOf(context).bottom + Toast.bottomGap,
      child: Motion.reduced(context)
          ? card
          : FadeTransition(
              opacity: _enter,
              child: SlideTransition(position: _rise, child: card),
            ),
    );
  }

  Widget _card(BuildContext context, PortalThemeTokens tokens) {
    return Align(
      alignment: Alignment.bottomCenter,
      heightFactor: 1,
      child: Semantics(
        container: true,
        liveRegion: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: _leave,
          child: Container(
            key: Toast.cardKey,
            constraints: const BoxConstraints(maxWidth: 420),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: tokens.card,
              borderRadius: BorderRadius.circular(tokens.radius),
              border:
                  Border.all(color: tokens.border, width: tokens.borderWidth),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _dot(context, tokens),
                Flexible(
                  child: Text(
                    widget.message,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(color: tokens.text, height: 1.35),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _dot(BuildContext context, PortalThemeTokens tokens) {
    return Container(
      width: 8,
      height: 8,
      margin: const EdgeInsets.only(top: 6, right: 12),
      decoration: BoxDecoration(
        color: _accent(context, tokens),
        shape: BoxShape.circle,
      ),
    );
  }

  /// One tint per kind of news, each already a light and dark pair in the
  /// theme, so the dot reads on either surface. It is a marker, not the text:
  /// the message itself always carries the theme's readable text colour.
  Color _accent(BuildContext context, PortalThemeTokens tokens) {
    return switch (widget.type) {
      ToastType.success => Theme.of(context).brightness == Brightness.dark
          ? AppTheme.successDark
          : AppTheme.success,
      ToastType.error => AppTheme.dangerTextFor(context),
      ToastType.info => tokens.accent,
    };
  }
}

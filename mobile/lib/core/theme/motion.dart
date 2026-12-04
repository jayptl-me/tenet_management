import 'package:flutter/material.dart';

/// The interaction ladder, in one place for the whole app.
///
/// The web app states the same ladder in `apps/web/src/lib/motion-timing.ts`
/// and in the `--duration-*` variables in its stylesheet. This is the mobile
/// copy: the same six step names, the same milliseconds and the same three
/// curves, so a sheet on the phone arrives at the pace a panel arrives in the
/// browser.
///
/// Jay, 4 Dec: "Each component should open with its proper motion, butter
/// smooth motion." That is why a component asks for a step by name and never
/// writes a millisecond count of its own: one edit here moves every screen.
class Motion {
  const Motion._();

  static const press = Duration(milliseconds: 80);
  static const hover = Duration(milliseconds: 120);
  static const exit = Duration(milliseconds: 120);
  static const surface = Duration(milliseconds: 200);
  static const large = Duration(milliseconds: 240);
  static const page = Duration(milliseconds: 300);

  /// The ladder with every step running. Prefer [Motion.of] at a call site.
  static const ladder = MotionDurations(
      press: press,
      hover: hover,
      exit: exit,
      surface: surface,
      large: large,
      page: page);

  /// The same ladder with every step at zero: the still frame a phone that
  /// asked for reduced motion should get, instead of one it has to watch.
  static const still = MotionDurations(
      press: Duration.zero,
      hover: Duration.zero,
      exit: Duration.zero,
      surface: Duration.zero,
      large: Duration.zero,
      page: Duration.zero);

  /// True when the platform asks the app to drop motion: Android's "remove
  /// animations", iOS's Reduce Motion, or a test's `disableAnimations`.
  static bool reduced(BuildContext context) =>
      MediaQuery.maybeOf(context)?.disableAnimations ?? false;

  /// The steps to use in this frame. Under reduced motion every one is
  /// [Duration.zero], so a sheet still arrives: instantly, at its final place.
  static MotionDurations of(BuildContext context) =>
      reduced(context) ? still : ladder;
}

/// One frame's worth of the ladder. The two constants on [Motion] are the only
/// intended instances; a widget reads the fields, it does not build its own.
@immutable
class MotionDurations {
  const MotionDurations({
    required this.press,
    required this.hover,
    required this.exit,
    required this.surface,
    required this.large,
    required this.page,
  });

  final Duration press;
  final Duration hover;
  final Duration exit;
  final Duration surface;
  final Duration large;
  final Duration page;
}

/// Arrivals, departures, and the only overshoot this app allows. Same control
/// points as `easings` in `apps/web/src/lib/motion-timing.ts`.
class MotionCurves {
  const MotionCurves._();

  /// Arrivals: starts fast, lands softly.
  static const outSoft = Cubic(0.05, 0.7, 0.1, 1);

  /// Departures: starts slow, leaves quickly. Always the pair of [outSoft].
  static const inSoft = Cubic(0.3, 0, 0.8, 0.15);

  /// The one overshoot: about 5% past the target, never a wobble.
  static const overshoot = Cubic(0.34, 1.3, 0.5, 1);
}

/// A fade plus a small rise, on the arrival curve. It is deliberately not
/// Material's zoom: a zoom draws the eye to the transition, and the point of
/// the page step is that the next screen simply arrives.
class MotionPageTransitionsBuilder extends PageTransitionsBuilder {
  const MotionPageTransitionsBuilder();

  /// The page step, not Material's own 300 ms guess, so the ladder in this
  /// file is the only place page timing is written down.
  @override
  Duration get transitionDuration => Motion.page;

  /// Leaving is the exit step: quicker than the arrival it mirrors.
  @override
  Duration get reverseTransitionDuration => Motion.exit;

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    if (Motion.reduced(context)) return child;
    return _MotionPageTransition(animation: animation, child: child);
  }
}

/// The move itself. It is stateful so the curve is built once and disposed with
/// the route: `buildTransitions` runs on every frame of the transition, and a
/// curve created there would add another listener to the route each frame.
class _MotionPageTransition extends StatefulWidget {
  const _MotionPageTransition({required this.animation, required this.child});

  final Animation<double> animation;
  final Widget child;

  @override
  State<_MotionPageTransition> createState() => _MotionPageTransitionState();
}

class _MotionPageTransitionState extends State<_MotionPageTransition> {
  late CurvedAnimation _curved;

  @override
  void initState() {
    super.initState();
    _curved = _curveFor(widget.animation);
  }

  CurvedAnimation _curveFor(Animation<double> parent) => CurvedAnimation(
        parent: parent,
        curve: MotionCurves.outSoft,
        reverseCurve: MotionCurves.inSoft,
      );

  @override
  void didUpdateWidget(_MotionPageTransition oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!identical(oldWidget.animation, widget.animation)) {
      _curved.dispose();
      _curved = _curveFor(widget.animation);
    }
  }

  @override
  void dispose() {
    _curved.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _curved,
      child: SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0, 0.02),
          end: Offset.zero,
        ).animate(_curved),
        child: widget.child,
      ),
    );
  }
}

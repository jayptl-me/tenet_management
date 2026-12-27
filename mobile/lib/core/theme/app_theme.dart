import 'package:material_ui/material_ui.dart';
import 'package:google_fonts/google_fonts.dart';

import 'motion.dart';

enum PortalThemeId {
  softClay,
  calmTeal,
  warmEditorial,
  softNeumorph,
  sageSand,
  boldAmber,
}

class PortalThemeTokens extends ThemeExtension<PortalThemeTokens> {
  const PortalThemeTokens({
    required this.id,
    required this.label,
    required this.bg,
    required this.card,
    required this.text,
    required this.muted,
    required this.accent,
    required this.onAccent,
    required this.border,
    required this.skeleton,
    required this.radius,
    required this.borderWidth,
    required this.editorial,
    required this.neumorph,
  });
  final PortalThemeId id;
  final String label;
  final Color bg, card, text, muted, accent, onAccent, border, skeleton;
  final double radius, borderWidth;
  final bool editorial, neumorph;
  @override
  PortalThemeTokens copyWith() => this;
  @override
  PortalThemeTokens lerp(ThemeExtension<PortalThemeTokens>? other, double t) =>
      t < .5 ? this : (other is PortalThemeTokens ? other : this);
}

class _Spec {
  const _Spec(
    this.id,
    this.label,
    this.light,
    this.dark,
    this.radius, {
    this.borderWidth = 1,
    this.editorial = false,
    this.neumorph = false,
  });
  final PortalThemeId id;
  final String label;
  final List<int> light, dark;
  final double radius, borderWidth;
  final bool editorial, neumorph;
}

Color _c(int v) => Color(0xff000000 + v);
PortalThemeTokens _tokens(_Spec s, Brightness b) {
  final x = b == Brightness.light ? s.light : s.dark;
  return PortalThemeTokens(
    id: s.id,
    label: s.label,
    bg: _c(x[0]),
    card: _c(x[1]),
    text: _c(x[2]),
    muted: _c(x[3]),
    accent: _c(x[4]),
    onAccent: _c(x[5]),
    border: _c(x[6]),
    skeleton: Color.alphaBlend(
      _c(x[2]).withValues(alpha: b == Brightness.light ? 0.14 : 0.22),
      _c(x[1]),
    ),
    radius: s.radius,
    borderWidth: s.borderWidth,
    editorial: s.editorial,
    neumorph: s.neumorph,
  );
}

const _specs = [
  _Spec(
    PortalThemeId.softClay,
    'Soft Clay',
    [0xF3EDE6, 0xFFFBF6, 0x2B2521, 0x6B6259, 0xB4553A, 0xFFFFFF, 0xE7DDD3],
    [0x221D19, 0x2C2621, 0xF1E9E1, 0xB3A79C, 0xD97757, 0x1A1512, 0x3A332C],
    14,
  ),
  _Spec(
    PortalThemeId.calmTeal,
    'Calm Teal',
    [0xF6FAF9, 0xFFFFFF, 0x0F1F1C, 0x5F726E, 0x0F766E, 0xFFFFFF, 0xDCE7E4],
    [0x0E1716, 0x14201E, 0xE6F0EE, 0x9FB3AF, 0x2DD4BF, 0x06201C, 0x22302D],
    10,
  ),
  _Spec(
    PortalThemeId.warmEditorial,
    'Warm Editorial',
    [0xFAF7F2, 0xFFFDF9, 0x1C1917, 0x6B6259, 0x8C3B2E, 0xFFFFFF, 0xE5DED4],
    [0x171412, 0x201C19, 0xF2EDE6, 0xB5A99C, 0xC06A5B, 0x1A1210, 0x322B26],
    2,
    editorial: true,
  ),
  _Spec(
    PortalThemeId.softNeumorph,
    'Soft Neumorph',
    [0xEEF1F7, 0xEEF1F7, 0x2A2F45, 0x5F6680, 0x4F5BE8, 0xFFFFFF, 0xE2E6F0],
    [0x12141C, 0x1A1D28, 0xE6E9F5, 0x9AA2BF, 0x7C8AFF, 0x0E1020, 0x232838],
    20,
    neumorph: true,
  ),
  _Spec(
    PortalThemeId.sageSand,
    'Sage & Sand',
    [0xF2F4EC, 0xFBFCF7, 0x243024, 0x5F6D59, 0x5F7A52, 0xFFFFFF, 0xDDE3D3],
    [0x161A14, 0x1E231A, 0xE8EDE2, 0xA3B096, 0x8FA97E, 0x10160E, 0x2C3526],
    16,
  ),
  _Spec(
    PortalThemeId.boldAmber,
    'Bold Amber',
    [0xFFFDF6, 0xFFFFFF, 0x111111, 0x555555, 0xD97706, 0x111111, 0x111111],
    [0x111111, 0x1A1A1A, 0xF5F5F5, 0xA0A0A0, 0xF59E0B, 0x111111, 0xF5F5F5],
    4,
    borderWidth: 2,
  ),
];

class AppTheme {
  AppTheme._();

  /// Every platform moves between screens the same way: the fade and small
  /// rise from `motion.dart`, not Material's per-platform defaults. One
  /// builder, so a resident on Android and a resident on iOS see one app.
  static const pageTransitionsTheme = PageTransitionsTheme(
    builders: {
      TargetPlatform.android: MotionPageTransitionsBuilder(),
      TargetPlatform.iOS: MotionPageTransitionsBuilder(),
      TargetPlatform.fuchsia: MotionPageTransitionsBuilder(),
      TargetPlatform.linux: MotionPageTransitionsBuilder(),
      TargetPlatform.macOS: MotionPageTransitionsBuilder(),
      TargetPlatform.windows: MotionPageTransitionsBuilder(),
    },
  );

  static Color mutedFor(BuildContext context) =>
      Theme.of(context).colorScheme.onSurfaceVariant;

  static const danger = Color(0xFFDC2626),
      dangerSoft = Color(0xFFFEF2F2),
      dangerText = Color(0xFF991B1B),
      warning = Color(0xFFD97706),
      warningSoft = Color(0xFFFEF3C7),
      warningText = Color(0xFF92400E),
      success = Color(0xFF065F46),
      successSoft = Color(0xFFECFDF5),
      successDark = Color(0xFF34D399),
      warningDark = Color(0xFFFBBF24),
      dangerDark = Color(0xFFF87171),
      info = Color(0xFF1D4ED8),
      infoDark = Color(0xFF93C5FD),
      infoSoft = Color(0xFFEFF6FF),
      muted = Color(0xFF64748B),
      mutedSoft = Color(0xFF94A3B8),
      brand = Color(0xFF0F766E),
      brandDark = Color(0xFF115E59),
      surface = Color(0xFFF3EDE6),
      card = Color(0xFFFFFFFF);

  /// Foreground paired with the constant [brand] fill. NOT
  /// `colorScheme.onPrimary`: that pairs with `primary`/accent per theme
  /// and measures only ~3.1-3.5:1 against [brand] in dark mode.
  static const Color onBrand = Color(0xFFFFFFFF);

  /// Danger copy is a brightness pair: the dark red that reads on a light
  /// card is nearly invisible on a dark one, so dark mode uses the lighter red.
  static Color dangerTextFor(BuildContext context) {
    return Theme.of(context).brightness == Brightness.dark
        ? dangerDark
        : dangerText;
  }

  /// Warning surfaces must stay inside the active light or dark theme. The
  /// dark variant keeps the warning hue but puts it on the theme card instead
  /// of leaving a cream light-mode panel inside a dark screen.
  static ({Color bg, Color text, Color border}) warningBannerColors(
    BuildContext context,
  ) {
    if (Theme.of(context).brightness == Brightness.dark) {
      final tokens = tokensOf(context);
      return (
        bg: Color.alphaBlend(warning.withValues(alpha: 0.14), tokens.card),
        text: warningDark,
        border: warningDark.withValues(alpha: 0.45),
      );
    }
    return (
      bg: warningSoft,
      text: warningText,
      border: warning.withValues(alpha: 0.35),
    );
  }

  static ({Color bg, Color text, Color border}) dangerBannerColors(
    BuildContext context,
  ) {
    if (Theme.of(context).brightness == Brightness.dark) {
      final tokens = tokensOf(context);
      return (
        bg: Color.alphaBlend(danger.withValues(alpha: 0.16), tokens.card),
        text: dangerDark,
        border: dangerDark.withValues(alpha: 0.45),
      );
    }
    return (
      bg: dangerSoft,
      text: dangerText,
      border: danger.withValues(alpha: 0.35),
    );
  }

  static List<PortalThemeTokens> themes(Brightness b) => [
        for (final s in _specs) _tokens(s, b),
      ];
  static PortalThemeTokens tokensOf(BuildContext context) =>
      Theme.of(context).extension<PortalThemeTokens>() ??
      themes(Brightness.light).first;
  static ThemeData light([PortalThemeId id = PortalThemeId.softClay]) =>
      _make(id, Brightness.light);
  static ThemeData dark([PortalThemeId id = PortalThemeId.softClay]) =>
      _make(id, Brightness.dark);
  static ThemeData forMode(PortalThemeId id, Brightness b) => _make(id, b);
  static ThemeData _make(PortalThemeId id, Brightness brightness) {
    final spec = _specs.firstWhere(
      (x) => x.id == id,
      orElse: () => _specs.first,
    );
    final t = _tokens(spec, brightness);
    final base = ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: t.bg,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: t.accent,
        onPrimary: t.onAccent,
        primaryContainer: Color.alphaBlend(
          t.accent.withValues(alpha: brightness == Brightness.dark ? .22 : .16),
          t.card,
        ),
        onPrimaryContainer: t.text,
        secondary: t.accent,
        onSecondary: t.onAccent,
        error: danger,
        onError: Colors.white,
        errorContainer: brightness == Brightness.dark
            ? Color.alphaBlend(danger.withValues(alpha: .16), t.card)
            : dangerSoft,
        onErrorContainer:
            brightness == Brightness.dark ? dangerDark : dangerText,
        surface: t.card,
        onSurface: t.text,
        onSurfaceVariant: t.muted,
        outline: t.border,
        outlineVariant: t.border,
      ),
      extensions: [t],
    );
    final serif = spec.editorial;
    TextTheme tt(TextTheme x) => TextTheme(
          displayLarge: _font(serif, textStyle: x.displayLarge, color: t.text),
          displayMedium:
              _font(serif, textStyle: x.displayMedium, color: t.text),
          displaySmall: _font(serif, textStyle: x.displaySmall, color: t.text),
          headlineLarge: _font(
            serif,
            textStyle: x.headlineLarge,
            color: t.text,
            fontWeight: FontWeight.w800,
          ),
          headlineMedium: _font(
            serif,
            textStyle: x.headlineMedium,
            color: t.text,
            fontWeight: FontWeight.w800,
          ),
          headlineSmall: _font(
            serif,
            textStyle: x.headlineSmall,
            color: t.text,
            fontWeight: FontWeight.w800,
          ),
          titleLarge: _font(
            serif,
            textStyle: x.titleLarge,
            color: t.text,
            fontWeight: FontWeight.w800,
          ),
          titleMedium: _font(serif, textStyle: x.titleMedium, color: t.text),
          titleSmall: _font(serif, textStyle: x.titleSmall, color: t.text),
          bodyLarge: _font(false, textStyle: x.bodyLarge, color: t.text),
          bodyMedium: _font(false, textStyle: x.bodyMedium, color: t.text),
          bodySmall: _font(false, textStyle: x.bodySmall, color: t.muted),
          labelLarge: _font(
            false,
            textStyle: x.labelLarge,
            color: t.text,
            fontWeight:
                spec.id == PortalThemeId.boldAmber ? FontWeight.w800 : null,
            letterSpacing: spec.id == PortalThemeId.boldAmber ? 1.1 : null,
          ),
          labelMedium: _font(false, textStyle: x.labelMedium, color: t.text),
          labelSmall: _font(false, textStyle: x.labelSmall, color: t.muted),
        );
    return base.copyWith(
      textTheme: tt(base.textTheme),
      pageTransitionsTheme: AppTheme.pageTransitionsTheme,
      appBarTheme: AppBarTheme(
        centerTitle: false,
        elevation: 0,
        backgroundColor: t.card,
        foregroundColor: t.text,
        titleTextStyle: _font(
          serif,
          fontSize: 18,
          fontWeight: FontWeight.w800,
          color: t.text,
        ),
      ),
      // material_ui 1.12.0 (30 Nov 2026) moved the dialog, sheet and drawer
      // barrier from Colors.black54 to ColorScheme.scrim at 32% (lighter).
      // Pinned on all three to keep today's dimming; the lighter scrim is its
      // own look pick later.
      dialogTheme: const DialogThemeData(
        barrierColor: Colors.black54,
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        modalBarrierColor: Colors.black54,
      ),
      drawerTheme: const DrawerThemeData(
        scrimColor: Colors.black54,
      ),
      cardTheme: CardThemeData(
        color: t.card,
        elevation: spec.neumorph ? 2 : 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(t.radius),
          side: BorderSide(color: t.border, width: t.borderWidth),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: t.card,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radius),
          borderSide: BorderSide(color: t.muted, width: t.borderWidth),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: t.accent,
          foregroundColor: t.onAccent,
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: t.card,
        indicatorColor: t.accent.withValues(alpha: .14),
        labelTextStyle: WidgetStatePropertyAll(
          _font(
            false,
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: t.text,
          ),
        ),
      ),
    );
  }

  static TextStyle _font(
    bool serif, {
    TextStyle? textStyle,
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
    double? letterSpacing,
  }) =>
      serif
          ? GoogleFonts.merriweather(
              textStyle: textStyle,
              fontSize: fontSize,
              fontWeight: fontWeight,
              color: color,
              letterSpacing: letterSpacing,
            )
          : GoogleFonts.inter(
              textStyle: textStyle,
              fontSize: fontSize,
              fontWeight: fontWeight,
              color: color,
              letterSpacing: letterSpacing,
            );
}

import 'package:material_ui/material_ui.dart';

class BedLineIllustration extends StatelessWidget {
  const BedLineIllustration({
    super.key,
    required this.color,
    this.accentColor,
    this.outlineOnly = false,
    this.height = 76,
  });

  final Color color;
  final Color? accentColor;
  final bool outlineOnly;
  final double height;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      width: double.infinity,
      child: CustomPaint(
        painter: _BedLinePainter(
          color: color,
          accentColor: accentColor ?? color,
          outlineOnly: outlineOnly,
        ),
      ),
    );
  }
}

class _BedLinePainter extends CustomPainter {
  const _BedLinePainter({
    required this.color,
    required this.accentColor,
    required this.outlineOnly,
  });

  final Color color;
  final Color accentColor;
  final bool outlineOnly;

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 180;
    final sy = size.height / 96;
    final scale = sx < sy ? sx : sy;
    final dx = (size.width - 180 * scale) / 2;
    final dy = (size.height - 96 * scale) / 2;
    canvas.translate(dx, dy);
    canvas.scale(scale);

    final line = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final accent = Paint()
      ..color = accentColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    void lineTo(double x1, double y1, double x2, double y2) =>
        canvas.drawLine(Offset(x1, y1), Offset(x2, y2), line);

    lineTo(18, 72, 18, 28);
    lineTo(162, 72, 162, 44);
    lineTo(25, 72, 170, 72);
    lineTo(30, 78, 30, 72);
    lineTo(150, 78, 150, 72);

    final frame = Path()
      ..moveTo(18, 42)
      ..lineTo(40, 42)
      ..cubicTo(48, 42, 54, 48, 54, 56)
      ..lineTo(54, 72);
    canvas.drawPath(frame, line);

    final mattress = RRect.fromRectAndRadius(
      const Rect.fromLTWH(54, 58, 108, 14),
      const Radius.circular(2),
    );
    canvas.drawRRect(mattress, line);

    final pillow = Path()
      ..moveTo(54, 44)
      ..lineTo(82, 44)
      ..cubicTo(90, 44, 96, 50, 96, 58)
      ..lineTo(54, 58)
      ..close();
    canvas.drawPath(pillow, outlineOnly ? line : accent);

    final blanket = Path()
      ..moveTo(96, 48)
      ..cubicTo(114, 41, 138, 41, 162, 50)
      ..lineTo(162, 58)
      ..lineTo(96, 58)
      ..close();
    canvas.drawPath(blanket, line);
    if (!outlineOnly) {
      canvas.drawLine(const Offset(106, 56), const Offset(116, 51), accent);
      canvas.drawLine(const Offset(116, 51), const Offset(126, 56), accent);
    }

    if (outlineOnly) {
      final available = Path()
        ..moveTo(28, 34)
        ..cubicTo(33, 29, 41, 29, 46, 34);
      canvas.drawPath(available, line);
    }
  }

  @override
  bool shouldRepaint(covariant _BedLinePainter oldDelegate) =>
      color != oldDelegate.color ||
      accentColor != oldDelegate.accentColor ||
      outlineOnly != oldDelegate.outlineOnly;
}

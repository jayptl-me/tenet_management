import 'package:material_ui/material_ui.dart';

/// Section heading used across tenant and guardian portal screens.
class PortalSectionTitle extends StatelessWidget {
  const PortalSectionTitle(
    this.title, {
    super.key,
    this.padding = const EdgeInsets.only(bottom: 8),
    this.style,
    this.small = false,
  });

  final String title;
  final EdgeInsetsGeometry padding;
  final TextStyle? style;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final baseStyle = small ? textTheme.titleSmall : textTheme.titleMedium;
    return Padding(
      padding: padding,
      child: Text(
        title,
        style: style ?? baseStyle?.copyWith(fontWeight: FontWeight.w800),
      ),
    );
  }
}

/// Key-value detail row used across tenant and guardian portal screens.
class PortalKeyValueRow extends StatelessWidget {
  const PortalKeyValueRow({
    super.key,
    required this.label,
    required this.value,
    this.padding = const EdgeInsets.symmetric(vertical: 4),
    this.labelFontSize,
    this.labelFontWeight = FontWeight.w600,
    this.valueFontSize,
    this.valueFontWeight = FontWeight.w700,
    this.flexibleValue = true,
    this.valueTextAlign = TextAlign.end,
  })  : _isTile = false,
        contentPadding = const EdgeInsets.symmetric(horizontal: 16);

  /// Dense [ListTile] layout used on profile detail cards.
  const PortalKeyValueRow.tile({
    super.key,
    required this.label,
    required this.value,
    this.contentPadding = const EdgeInsets.symmetric(horizontal: 16),
    this.labelFontSize = 13,
    this.labelFontWeight,
    this.valueFontSize,
    this.valueFontWeight = FontWeight.w700,
  })  : _isTile = true,
        padding = EdgeInsets.zero,
        flexibleValue = false,
        valueTextAlign = null;

  final String label;
  final String value;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry contentPadding;
  final double? labelFontSize;
  final FontWeight? labelFontWeight;
  final double? valueFontSize;
  final FontWeight? valueFontWeight;
  final bool flexibleValue;
  final TextAlign? valueTextAlign;
  final bool _isTile;

  @override
  Widget build(BuildContext context) {
    final labelStyle = TextStyle(
      fontSize: labelFontSize,
      color: Theme.of(context).colorScheme.onSurfaceVariant,
      fontWeight: labelFontWeight,
    );
    final valueStyle = TextStyle(
      fontSize: valueFontSize,
      fontWeight: valueFontWeight,
    );

    if (_isTile) {
      return ListTile(
        dense: true,
        contentPadding: contentPadding,
        title: Text(label, style: labelStyle),
        trailing: Text(value, style: valueStyle),
      );
    }

    final valueText = Text(
      value,
      textAlign: flexibleValue ? valueTextAlign : null,
      style: valueStyle,
    );

    return Padding(
      padding: padding,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: labelStyle),
          if (flexibleValue) Flexible(child: valueText) else valueText,
        ],
      ),
    );
  }
}

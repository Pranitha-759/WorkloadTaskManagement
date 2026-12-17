package com.worksphere.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val NavyPrimary = Color(0xFF17243A)
val BlueAccent = Color(0xFF2563EB)
val DarkSlate = Color(0xFF1E293B)
val BgCanvas = Color(0xFFF5F7FA)
val SurfaceWhite = Color(0xFFFFFFFF)
val BorderGray = Color(0xFFE2E8F0)
val TextPrimary = Color(0xFF172033)
val TextSecondary = Color(0xFF64748B)
val TextMuted = Color(0xFF94A3B8)

val SuccessGreen = Color(0xFF16A34A)
val SuccessBg = Color(0xFFF0FDF4)
val WarningAmber = Color(0xFFD97706)
val WarningBg = Color(0xFFFFFBEB)
val DangerRed = Color(0xFFDC2626)
val DangerBg = Color(0xFFFEF2F2)
val InfoBg = Color(0xFFEFF6FF)

private val WorkSphereColorScheme = lightColorScheme(
    primary = NavyPrimary,
    onPrimary = Color.White,
    secondary = BlueAccent,
    onSecondary = Color.White,
    tertiary = DarkSlate,
    background = BgCanvas,
    onBackground = TextPrimary,
    surface = SurfaceWhite,
    onSurface = TextPrimary,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = TextSecondary,
    outline = BorderGray,
    error = DangerRed,
    onError = Color.White,
)

private val WorkSphereTypography = Typography(
    headlineSmall = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary),
    titleLarge = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary),
    titleMedium = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary),
    titleSmall = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary),
    bodyMedium = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Normal, color = TextPrimary),
    bodySmall = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Normal, color = TextSecondary),
    labelMedium = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.Medium, color = TextSecondary),
    labelSmall = TextStyle(fontSize = 10.sp, fontWeight = FontWeight.Medium, color = TextMuted),
)

@Composable
fun WorkSphereTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = WorkSphereColorScheme,
        typography = WorkSphereTypography,
        content = content
    )
}

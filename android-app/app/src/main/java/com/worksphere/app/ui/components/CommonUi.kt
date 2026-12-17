package com.worksphere.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.ui.theme.*

@Composable
fun EnterpriseCard(
    modifier: Modifier = Modifier,
    containerColor: Color = SurfaceWhite,
    borderColor: Color = BorderGray,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    if (onClick != null) {
        Surface(
            onClick = onClick,
            modifier = modifier.fillMaxWidth(),
            shape = RoundedCornerShape(10.dp),
            color = containerColor,
            border = BorderStroke(1.dp, borderColor),
        ) {
            Column(modifier = Modifier.padding(14.dp), content = content)
        }
    } else {
        Surface(
            modifier = modifier.fillMaxWidth(),
            shape = RoundedCornerShape(10.dp),
            color = containerColor,
            border = BorderStroke(1.dp, borderColor),
        ) {
            Column(modifier = Modifier.padding(14.dp), content = content)
        }
    }
}

@Composable
fun KpiTile(
    label: String,
    value: String,
    accent: Color = NavyPrimary,
    modifier: Modifier = Modifier,
) {
    EnterpriseCard(modifier = modifier) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = TextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = value,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = accent
        )
    }
}

@Composable
fun StatusPill(text: String, fg: Color, bg: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(6.dp))
            .background(bg)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(
            text = text.replace('_', ' ').uppercase(),
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            maxLines = 1
        )
    }
}

fun workloadColors(level: String): Pair<Color, Color> = when (level) {
    "underutilized" -> SuccessGreen to SuccessBg
    "balanced" -> BlueAccent to InfoBg
    "near_capacity" -> WarningAmber to WarningBg
    "overloaded" -> DangerRed to DangerBg
    else -> TextSecondary to Color(0xFFF1F5F9)
}

fun taskStatusColors(status: String): Pair<Color, Color> = when (status) {
    "completed" -> SuccessGreen to SuccessBg
    "in_progress" -> BlueAccent to InfoBg
    "under_review" -> WarningAmber to WarningBg
    "blocked" -> DangerRed to DangerBg
    else -> TextSecondary to Color(0xFFF1F5F9)
}

fun priorityColors(priority: String): Pair<Color, Color> = when (priority) {
    "critical" -> DangerRed to DangerBg
    "high" -> WarningAmber to WarningBg
    "medium" -> BlueAccent to InfoBg
    else -> TextSecondary to Color(0xFFF1F5F9)
}

@Composable
fun LoadingStateBox(message: String = "Loading WorkSphere data...") {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 48.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = BlueAccent, strokeWidth = 3.dp)
            Spacer(modifier = Modifier.height(10.dp))
            Text(message, fontSize = 12.sp, color = TextSecondary)
        }
    }
}

@Composable
fun ErrorBanner(message: String, onRetry: (() -> Unit)? = null) {
    EnterpriseCard(containerColor = DangerBg, borderColor = DangerRed.copy(alpha = 0.35f)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = DangerRed, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(8.dp))
            Text(message, fontSize = 12.sp, color = DangerRed, modifier = Modifier.weight(1f))
            if (onRetry != null) {
                TextButton(onClick = onRetry) {
                    Text("Retry", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary)
                }
            }
        }
    }
}

@Composable
fun StageProgressBar(progress: Int, completed: Int, total: Int) {
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (total > 0) "$completed/$total Stages Done • ${total - completed} Pending" else "No stages",
                fontSize = 11.sp,
                color = TextSecondary
            )
            Text(
                text = "$progress%",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = if (progress >= 100) SuccessGreen else NavyPrimary
            )
        }
        Spacer(modifier = Modifier.height(4.dp))
        LinearProgressIndicator(
            progress = { (progress.coerceIn(0, 100)) / 100f },
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(4.dp)),
            color = if (progress >= 100) SuccessGreen else BlueAccent,
            trackColor = Color(0xFFE2E8F0)
        )
    }
}

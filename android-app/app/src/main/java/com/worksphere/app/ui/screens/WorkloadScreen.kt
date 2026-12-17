package com.worksphere.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.data.model.*
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.*
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun WorkloadScreen(
    apiClient: ApiClient,
    onOpenTask: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var activeTab by remember { mutableStateOf("heatmap") } // heatmap | teams | alerts
    var daysRange by remember { mutableStateOf(14) } // 7 | 14 | 30

    var heatmapData by remember { mutableStateOf<HeatmapDataDto?>(null) }
    var teamsList by remember { mutableStateOf<List<TeamWorkloadDto>>(emptyList()) }
    var alertsData by remember { mutableStateOf<AlertsSummaryDto?>(null) }

    var selectedDrill by remember { mutableStateOf<Pair<HeatmapRowDto, HeatmapCellDto>?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    fun loadTabData() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                val api = apiClient.getApi()
                when (activeTab) {
                    "heatmap" -> {
                        val res = api.getHeatmap(days = daysRange)
                        if (res.success && res.data != null) heatmapData = res.data
                    }
                    "teams" -> {
                        val res = api.getTeamsWorkload()
                        if (res.success && res.data != null) teamsList = res.data
                    }
                    "alerts" -> {
                        val res = api.getAlertsSummary()
                        if (res.success && res.data != null) alertsData = res.data
                    }
                }
            } catch (e: Throwable) {
                errorMsg = e.friendlyError()
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(activeTab, daysRange) { loadTabData() }

    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        Text("Workload & Availability", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
        Text("Live 6d × 8.5h capacity math with 7 / 14 / 30-day switcher & cell drill-down.", fontSize = 12.sp, color = TextSecondary)
        Spacer(modifier = Modifier.height(10.dp))

        // Tab Switcher
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("heatmap" to "Heatmap Matrix", "teams" to "Team Workload", "alerts" to "Overload Alerts").forEach { (k, lbl) ->
                FilterChip(
                    selected = activeTab == k,
                    onClick = { activeTab = k },
                    label = { Text(lbl, fontSize = 11.sp) }
                )
            }
        }

        if (activeTab == "heatmap") {
            Spacer(modifier = Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Horizon:", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = TextSecondary)
                listOf(7, 14, 30).forEach { opt ->
                    FilterChip(
                        selected = daysRange == opt,
                        onClick = { daysRange = opt },
                        label = { Text("$opt Days", fontSize = 11.sp) }
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        when {
            isLoading -> LoadingStateBox("Calculating utilization matrix...")
            !errorMsg.isNullOrBlank() -> ErrorBanner(errorMsg!!, onRetry = { loadTabData() })
            activeTab == "heatmap" -> {
                val hm = heatmapData
                if (hm == null || hm.rows.isEmpty()) {
                    EnterpriseCard { Text("No active workload rows available.", color = TextSecondary) }
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            val s = hm.summary
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                KpiTile("Avg Util", "${s.averageUtilization}%", BlueAccent, Modifier.weight(1f))
                                KpiTile("Underutil", "${s.underutilizedCount}", SuccessGreen, Modifier.weight(1f))
                                KpiTile("Near Cap", "${s.nearCapacityCount}", WarningAmber, Modifier.weight(1f))
                                KpiTile("Overloaded", "${s.overloadedCount}", DangerRed, Modifier.weight(1f))
                            }
                        }

                        items(hm.rows, key = { it.employeeId }) { row ->
                            val (avgFg, avgBg) = workloadColors(row.workloadLevel)
                            EnterpriseCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(row.employeeName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                        Text(
                                            "${row.title ?: "Employee"} • ${row.departmentName ?: ""}",
                                            fontSize = 11.sp,
                                            color = TextSecondary
                                        )
                                    }
                                    StatusPill("${row.weeklyAverageUtilization}% ${daysRange}D", avgFg, avgBg)
                                }
                                Spacer(modifier = Modifier.height(10.dp))

                                // Scrollable Daily Cells
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    val dayNames = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
                                    row.cells.forEach { cell ->
                                        val (fg, bg) = if (cell.utilizationPercentage == 0.0) {
                                            TextMuted to Color(0xFFF8FAFC)
                                        } else {
                                            workloadColors(cell.workloadLevel)
                                        }
                                        Surface(
                                            onClick = { selectedDrill = row to cell },
                                            shape = RoundedCornerShape(8.dp),
                                            color = bg,
                                            modifier = Modifier
                                                .width(56.dp)
                                                .border(1.dp, fg.copy(alpha = 0.25f), RoundedCornerShape(8.dp))
                                        ) {
                                            Column(
                                                horizontalAlignment = Alignment.CenterHorizontally,
                                                modifier = Modifier.padding(vertical = 6.dp, horizontal = 4.dp)
                                            ) {
                                                Text(dayNames.getOrElse(cell.dayOfWeek) { "" }, fontSize = 9.sp, color = TextSecondary)
                                                Text(cell.date.drop(5), fontSize = 9.sp, color = TextMuted)
                                                Spacer(modifier = Modifier.height(2.dp))
                                                Text(
                                                    "${cell.utilizationPercentage.toInt()}%",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = fg,
                                                    textAlign = TextAlign.Center
                                                )
                                                if (!cell.holiday.isNullOrBlank()) {
                                                    Text("HOL", fontSize = 8.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                                } else if (!cell.leave.isNullOrBlank()) {
                                                    Text("LEAVE", fontSize = 8.sp, fontWeight = FontWeight.Bold, color = WarningAmber)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            activeTab == "teams" -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(teamsList, key = { it.teamId }) { team ->
                        val (fg, bg) = workloadColors(team.metrics.workloadLevel)
                        EnterpriseCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column(Modifier.weight(1f)) {
                                    Text(team.teamName, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                    Text("${team.departmentName} • ${team.metrics.memberCount} Members", fontSize = 12.sp, color = TextSecondary)
                                }
                                StatusPill("${team.metrics.averageUtilization}% Avg", fg, bg)
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                "Active Tasks: ${team.metrics.activeTasksCount} • Overdue: ${team.metrics.overdueTasksCount} • Planned ${team.metrics.totalPlannedHours}h / ${team.metrics.totalCapacityHours}h",
                                fontSize = 11.sp,
                                color = TextSecondary
                            )
                        }
                    }
                }
            }
            else -> {
                val al = alertsData
                if (al == null) {
                    EnterpriseCard { Text("No alert summary available.", color = TextSecondary) }
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                KpiTile("Overloaded Staff", "${al.overloadedStaff.size}", DangerRed, Modifier.weight(1f))
                                KpiTile("Overdue Tasks", "${al.overdueTasks.size}", WarningAmber, Modifier.weight(1f))
                                KpiTile("Due 48h", "${al.dueWithin48hTasks.size}", BlueAccent, Modifier.weight(1f))
                            }
                        }
                        if (al.overdueTasks.isNotEmpty()) {
                            item { Text("Overdue & Blocked Watchlist", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary) }
                            items(al.overdueTasks.take(10), key = { "od_${it._id}" }) { t ->
                                TaskSummaryCard(task = t, onClick = { onOpenTask(t._id) })
                            }
                        }
                        if (al.blockedTasks.isNotEmpty()) {
                            item { Text("Blocked Tasks", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = DangerRed) }
                            items(al.blockedTasks.take(10), key = { "bl_${it._id}" }) { t ->
                                TaskSummaryCard(task = t, onClick = { onOpenTask(t._id) })
                            }
                        }
                    }
                }
            }
        }
    }

    // Daily Cell Drill-Down Dialog
    if (selectedDrill != null) {
        val (emp, cell) = selectedDrill!!
        AlertDialog(
            onDismissRequest = { selectedDrill = null },
            title = {
                Column {
                    Text(emp.employeeName, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text("${cell.date} • ${cell.utilizationPercentage.toInt()}% Utilized", fontSize = 12.sp, color = TextSecondary)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        KpiTile("Scheduled", "${cell.scheduledHours}h", NavyPrimary, Modifier.weight(1f))
                        KpiTile("Available", "${cell.availableCapacityHours}h", SuccessGreen, Modifier.weight(1f))
                        KpiTile("Planned", "${cell.plannedHours}h", BlueAccent, Modifier.weight(1f))
                    }
                    if (!cell.holiday.isNullOrBlank()) {
                        Text("Public Holiday: ${cell.holiday}", fontSize = 12.sp, color = NavyPrimary, fontWeight = FontWeight.SemiBold)
                    }
                    if (!cell.leave.isNullOrBlank()) {
                        Text("Approved Leave: ${cell.leave}", fontSize = 12.sp, color = WarningAmber, fontWeight = FontWeight.SemiBold)
                    }
                    Text("Tasks Allocated (${cell.tasksCount}):", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                    if (cell.tasks.isEmpty()) {
                        Text("No active tasks scheduled on this day.", fontSize = 12.sp, color = TextSecondary)
                    } else {
                        cell.tasks.forEach { mini ->
                            TextButton(
                                onClick = {
                                    selectedDrill = null
                                    onOpenTask(mini._id)
                                },
                                contentPadding = PaddingValues(vertical = 2.dp)
                            ) {
                                Text("${mini.key} • ${mini.title} (${mini.status})", fontSize = 12.sp, color = BlueAccent)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { selectedDrill = null }) { Text("Close") }
            }
        )
    }
}

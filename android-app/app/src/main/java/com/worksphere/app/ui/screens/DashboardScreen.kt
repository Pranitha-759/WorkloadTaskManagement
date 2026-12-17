package com.worksphere.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.data.model.DashboardDataDto
import com.worksphere.app.data.model.TaskDto
import com.worksphere.app.data.model.UserDto
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.*
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun DashboardScreen(
    user: UserDto,
    apiClient: ApiClient,
    onOpenTask: (String) -> Unit,
    onGoWorkload: () -> Unit,
    onGoTasks: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var dashboardData by remember { mutableStateOf<DashboardDataDto?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    fun load() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                val res = apiClient.getApi().getDashboardStats()
                if (res.success && res.data != null) {
                    dashboardData = res.data
                } else {
                    errorMsg = "Could not load dashboard metrics."
                }
            } catch (e: Throwable) {
                errorMsg = e.friendlyError()
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(user._id) { load() }

    fun numVal(map: Map<String, Any?>?, key: String): String {
        val raw = map?.get(key) ?: return "0"
        return when (raw) {
            is Double -> if (raw % 1.0 == 0.0) raw.toInt().toString() else String.format("%.1f", raw)
            else -> raw.toString()
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Welcome, ${user.firstName.ifBlank { user.displayName }}",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyPrimary
                    )
                    Text(
                        text = "${user.title ?: user.role.uppercase()} • 6d × 8.5h Capacity Ledger",
                        fontSize = 12.sp,
                        color = TextSecondary
                    )
                }
                StatusPill(
                    text = user.role,
                    fg = BlueAccent,
                    bg = InfoBg
                )
            }
        }

        if (isLoading) {
            item { LoadingStateBox() }
            return@LazyColumn
        }

        if (!errorMsg.isNullOrBlank()) {
            item { ErrorBanner(message = errorMsg!!, onRetry = { load() }) }
            return@LazyColumn
        }

        val ov = dashboardData?.overview
        item {
            val tiles: List<Triple<String, String, androidx.compose.ui.graphics.Color>> = when (user.role) {
                "admin", "visitor" -> listOf(
                    Triple("Employees", numVal(ov, "totalEmployees"), NavyPrimary),
                    Triple("Active Tasks", numVal(ov, "activeTasks"), BlueAccent),
                    Triple("Overdue", numVal(ov, "overdueTasks"), DangerRed),
                    Triple("Pending Approvals", "${numVal(ov, "pendingTimesheets")}T / ${numVal(ov, "pendingLeaves")}L", WarningAmber),
                )
                "manager" -> listOf(
                    Triple("Avg Utilization", "${numVal(ov, "avgUtilization")}%", BlueAccent),
                    Triple("Overloaded", numVal(ov, "overloadedEmployeesCount"), DangerRed),
                    Triple("Team Staff", numVal(ov, "teamMembersCount"), NavyPrimary),
                    Triple("Overdue Tasks", numVal(ov, "overdueTasksCount"), WarningAmber),
                )
                "lead" -> listOf(
                    Triple("Sprint Active", numVal(ov, "activeTasksCount"), BlueAccent),
                    Triple("Blocked Tasks", numVal(ov, "blockedTasksCount"), DangerRed),
                    Triple("Team Members", numVal(ov, "membersCount"), NavyPrimary),
                    Triple("Pending Timesheets", numVal(ov, "pendingTimesheetsCount"), WarningAmber),
                )
                else -> listOf(
                    Triple("My Utilization", "${numVal(ov, "utilizationPercentage")}%", BlueAccent),
                    Triple("Available Cap", "${numVal(ov, "availableCapacityHours")}h", SuccessGreen),
                    Triple("In Progress", numVal(ov, "inProgressTasksCount"), NavyPrimary),
                    Triple("Week Logged", "${numVal(ov, "weeklyLoggedHours")}h", WarningAmber),
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    KpiTile(tiles[0].first, tiles[0].second, tiles[0].third, Modifier.weight(1f))
                    KpiTile(tiles[1].first, tiles[1].second, tiles[1].third, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    KpiTile(tiles[2].first, tiles[2].second, tiles[2].third, Modifier.weight(1f))
                    KpiTile(tiles[3].first, tiles[3].second, tiles[3].third, Modifier.weight(1f))
                }
            }
        }

        // Quick Action Row
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = onGoWorkload, modifier = Modifier.weight(1f)) {
                    Text("7/14/30D Heatmap", fontSize = 12.sp, color = NavyPrimary)
                }
                Button(
                    onClick = onGoTasks,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = BlueAccent)
                ) {
                    Text("Open Task Board", fontSize = 12.sp)
                }
            }
        }

        // Highlight Task List depending on role
        val taskList: List<TaskDto> = when (user.role) {
            "lead" -> dashboardData?.blockedTasks?.ifEmpty { dashboardData?.activeTasks } ?: emptyList()
            "employee" -> dashboardData?.myTasks ?: emptyList()
            else -> dashboardData?.recentTasks ?: dashboardData?.upcomingDeadlines ?: emptyList()
        }

        item {
            Text(
                text = when (user.role) {
                    "lead" -> "Blocked & Active Sprint Tasks (${taskList.size})"
                    "employee" -> "My Assigned Tasks (${taskList.size})"
                    else -> "Recent Tasks & Deadlines (${taskList.size})"
                },
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = NavyPrimary
            )
        }

        if (taskList.isEmpty()) {
            item {
                EnterpriseCard {
                    Text("No active tasks to display right now.", fontSize = 13.sp, color = TextSecondary)
                }
            }
        } else {
            items(taskList.take(12), key = { it._id }) { task ->
                TaskSummaryCard(task = task, onClick = { onOpenTask(task._id) })
            }
        }
    }
}

@Composable
fun TaskSummaryCard(task: TaskDto, onClick: () -> Unit) {
    val (stFg, stBg) = taskStatusColors(task.status)
    val (prFg, prBg) = priorityColors(task.priority)
    val stages = task.stages.orEmpty()
    val doneCount = stages.count { it.status == "completed" }
    val prog = task.progress ?: if (stages.isNotEmpty()) (doneCount * 100) / stages.size else 0

    EnterpriseCard(onClick = onClick) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(task.key.ifBlank { "TASK" }, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = BlueAccent)
                StatusPill(task.priority, prFg, prBg)
            }
            StatusPill(task.status, stFg, stBg)
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = task.title,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = TextPrimary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "${task.assignee?.label ?: "Unassigned"} • ${task.department?.label ?: "General"} • ${task.estimatedHours}h",
            fontSize = 11.sp,
            color = TextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (stages.isNotEmpty()) {
            Spacer(modifier = Modifier.height(8.dp))
            StageProgressBar(progress = prog, completed = doneCount, total = stages.size)
        }
    }
}

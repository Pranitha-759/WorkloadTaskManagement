package com.worksphere.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.data.model.*
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.*
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch
import java.time.LocalDate

@Composable
fun OperationsHubScreen(
    user: UserDto,
    apiClient: ApiClient,
) {
    val scope = rememberCoroutineScope()
    var subTab by remember { mutableStateOf("timesheets") } // timesheets | leaves | doubts
    var timesheets by remember { mutableStateOf<List<TimesheetDto>>(emptyList()) }
    var leaves by remember { mutableStateOf<List<LeaveDto>>(emptyList()) }
    var holidays by remember { mutableStateOf<List<HolidayDto>>(emptyList()) }
    var mentors by remember { mutableStateOf<List<MentorDto>>(emptyList()) }
    var myDoubtAvail by remember { mutableStateOf(false) }
    var doubtSessions by remember { mutableStateOf<List<DoubtSessionDto>>(emptyList()) }
    var leaderboard by remember { mutableStateOf<List<MentorDto>>(emptyList()) }

    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var feedbackMsg by remember { mutableStateOf<String?>(null) }

    var showLogTimeDialog by remember { mutableStateOf(false) }
    var showApplyLeaveDialog by remember { mutableStateOf(false) }
    var bookMentorTarget by remember { mutableStateOf<MentorDto?>(null) }
    var rateSessionTarget by remember { mutableStateOf<DoubtSessionDto?>(null) }

    val canReviewTimesheet = user.role in setOf("admin", "manager", "lead", "visitor")
    val canReviewLeave = user.role in setOf("admin", "manager", "visitor")

    fun load() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                val api = apiClient.getApi()
                when (subTab) {
                    "timesheets" -> {
                        val res = api.getTimesheets()
                        timesheets = res.data.orEmpty()
                    }
                    "leaves" -> {
                        val lRes = api.getLeaves()
                        val hRes = api.getHolidays()
                        leaves = lRes.data.orEmpty()
                        holidays = hRes.data.orEmpty()
                    }
                    "doubts" -> {
                        val mRes = api.getDoubtMentors()
                        val sRes = api.getDoubtSessions()
                        val lbRes = api.getDoubtLeaderboard()
                        mentors = mRes.data?.mentors.orEmpty()
                        myDoubtAvail = mRes.data?.myAvailability == true
                        doubtSessions = sRes.data.orEmpty()
                        leaderboard = lbRes.data.orEmpty()
                    }
                }
            } catch (e: Throwable) {
                errorMsg = e.friendlyError()
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(subTab) { load() }

    Scaffold(
        containerColor = BgCanvas,
        floatingActionButton = {
            if (subTab != "doubts") {
                FloatingActionButton(
                    onClick = {
                        if (subTab == "timesheets") showLogTimeDialog = true else showApplyLeaveDialog = true
                    },
                    containerColor = BlueAccent,
                    contentColor = SurfaceWhite
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "Add")
                }
            }
        }
    ) { inner ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(inner)
                .padding(16.dp)
        ) {
            Text("Operations Hub", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
            Text("Manage daily timesheets, leaves/holidays, and 1:1 mentor doubt sessions.", fontSize = 12.sp, color = TextSecondary)
            Spacer(modifier = Modifier.height(10.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("timesheets" to "Timesheets", "leaves" to "Leaves & Holidays", "doubts" to "Doubt Sessions").forEach { (k, lbl) ->
                    FilterChip(
                        selected = subTab == k,
                        onClick = { subTab = k; feedbackMsg = null },
                        label = { Text(lbl, fontSize = 11.sp) }
                    )
                }
            }

            if (!feedbackMsg.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(8.dp))
                EnterpriseCard(containerColor = SuccessBg, borderColor = SuccessGreen.copy(alpha = 0.4f)) {
                    Text(feedbackMsg!!, fontSize = 12.sp, color = NavyPrimary)
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            when {
                isLoading -> LoadingStateBox()
                !errorMsg.isNullOrBlank() -> ErrorBanner(errorMsg!!, onRetry = { load() })
                subTab == "timesheets" -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 72.dp)) {
                        if (timesheets.isEmpty()) {
                            item { EnterpriseCard { Text("No timesheet entries yet.", color = TextSecondary) } }
                        }
                        items(timesheets, key = { it._id }) { ts ->
                            val (fg, bg) = when (ts.status) {
                                "approved" -> SuccessGreen to SuccessBg
                                "rejected" -> DangerRed to DangerBg
                                else -> WarningAmber to WarningBg
                            }
                            EnterpriseCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(ts.employeeId?.label ?: user.displayName, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                    StatusPill(ts.status, fg, bg)
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text("${ts.taskId?.key ?: ts.taskId?.label ?: "Task"} • ${ts.hoursLogged}h on ${ts.date.take(10)}", fontSize = 12.sp, color = BlueAccent)
                                Text(ts.description, fontSize = 12.sp, color = TextPrimary)
                                if (canReviewTimesheet && ts.status == "submitted") {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    try {
                                                        apiClient.getApi().approveTimesheet(ts._id)
                                                        feedbackMsg = "Timesheet approved."
                                                        load()
                                                    } catch (e: Throwable) {
                                                        errorMsg = e.friendlyError()
                                                    }
                                                }
                                            },
                                            modifier = Modifier.weight(1f),
                                            colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen)
                                        ) { Text("Approve", fontSize = 11.sp) }
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    try {
                                                        apiClient.getApi().rejectTimesheet(ts._id)
                                                        feedbackMsg = "Timesheet rejected."
                                                        load()
                                                    } catch (e: Throwable) {
                                                        errorMsg = e.friendlyError()
                                                    }
                                                }
                                            },
                                            modifier = Modifier.weight(1f)
                                        ) { Text("Reject", fontSize = 11.sp, color = DangerRed) }
                                    }
                                }
                            }
                        }
                    }
                }
                subTab == "leaves" -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 72.dp)) {
                        item { Text("Leave Applications (${leaves.size})", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary) }
                        items(leaves, key = { it._id }) { lv ->
                            val (fg, bg) = when (lv.status) {
                                "approved" -> SuccessGreen to SuccessBg
                                "rejected" -> DangerRed to DangerBg
                                "cancelled" -> TextMuted to androidx.compose.ui.graphics.Color(0xFFF1F5F9)
                                else -> WarningAmber to WarningBg
                            }
                            EnterpriseCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${lv.employeeId?.label ?: "Staff"} • ${lv.leaveType.uppercase()}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                    StatusPill(lv.status, fg, bg)
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text("${lv.startDate.take(10)} → ${lv.endDate.take(10)} (${lv.totalDays ?: 1.0}d / ${lv.hoursDeducted ?: 8.5}h)", fontSize = 12.sp, color = TextSecondary)
                                Text(lv.reason, fontSize = 12.sp, color = TextPrimary)
                                if (lv.status == "pending") {
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (canReviewLeave) {
                                            Button(
                                                onClick = {
                                                    scope.launch {
                                                        try {
                                                            apiClient.getApi().approveLeave(lv._id)
                                                            feedbackMsg = "Leave approved."
                                                            load()
                                                        } catch (e: Throwable) {
                                                            errorMsg = e.friendlyError()
                                                        }
                                                    }
                                                },
                                                modifier = Modifier.weight(1f),
                                                colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen)
                                            ) { Text("Approve", fontSize = 11.sp) }
                                            OutlinedButton(
                                                onClick = {
                                                    scope.launch {
                                                        try {
                                                            apiClient.getApi().rejectLeave(lv._id)
                                                            feedbackMsg = "Leave rejected."
                                                            load()
                                                        } catch (e: Throwable) {
                                                            errorMsg = e.friendlyError()
                                                        }
                                                    }
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) { Text("Reject", fontSize = 11.sp, color = DangerRed) }
                                        }
                                        if (lv.employeeId?.id == user._id) {
                                            OutlinedButton(
                                                onClick = {
                                                    scope.launch {
                                                        try {
                                                            apiClient.getApi().cancelLeave(lv._id)
                                                            feedbackMsg = "Leave cancelled."
                                                            load()
                                                        } catch (e: Throwable) {
                                                            errorMsg = e.friendlyError()
                                                        }
                                                    }
                                                }
                                            ) { Text("Cancel", fontSize = 11.sp) }
                                        }
                                    }
                                }
                            }
                        }

                        item {
                            Spacer(modifier = Modifier.height(6.dp))
                            Text("Public Holidays (${holidays.size})", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                        }
                        items(holidays, key = { it._id }) { h ->
                            EnterpriseCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(h.name, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary)
                                    Text(h.date.take(10), fontSize = 12.sp, color = BlueAccent, fontWeight = FontWeight.Medium)
                                }
                            }
                        }
                    }
                }
                else -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(bottom = 32.dp)) {
                        item {
                            EnterpriseCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Available to Mentor Peers", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                        Text("Let teammates book 1:1 doubt clearing sessions with you.", fontSize = 11.sp, color = TextSecondary)
                                    }
                                    Switch(
                                        checked = myDoubtAvail,
                                        onCheckedChange = { checked ->
                                            scope.launch {
                                                try {
                                                    apiClient.getApi().toggleDoubtAvailability(ToggleDoubtAvailabilityRequest(checked))
                                                    myDoubtAvail = checked
                                                    feedbackMsg = if (checked) "You are now visible as Available for Doubts." else "Mentoring availability paused."
                                                } catch (e: Throwable) {
                                                    errorMsg = e.friendlyError()
                                                }
                                            }
                                        }
                                    )
                                }
                            }
                        }

                        item { Text("Skilled Mentors Available (${mentors.size})", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary) }
                        items(mentors.take(10), key = { it._id }) { m ->
                            EnterpriseCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(m.fullName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                        Text("${m.title ?: m.role ?: "Mentor"} • ★ ${String.format("%.1f", m.avgRating)} (${m.totalSessionsCompleted} sessions)", fontSize = 11.sp, color = TextSecondary)
                                        val skillNames = m.skills.orEmpty().map { it.label }.filter { it.isNotBlank() }.take(4)
                                        if (skillNames.isNotEmpty()) {
                                            Text(skillNames.joinToString(" · "), fontSize = 11.sp, color = BlueAccent)
                                        }
                                    }
                                    Button(
                                        onClick = { bookMentorTarget = m },
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                                    ) { Text("Book", fontSize = 11.sp) }
                                }
                            }
                        }

                        item { Text("My Doubt Sessions (${doubtSessions.size})", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary) }
                        items(doubtSessions, key = { it._id }) { ds ->
                            EnterpriseCard {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(ds.topic, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyPrimary, modifier = Modifier.weight(1f))
                                    StatusPill(ds.status, BlueAccent, InfoBg)
                                }
                                Text(
                                    "Mentor: ${ds.mentorId?.label ?: "-"} • ${ds.scheduledDate.take(10)} ${ds.timeSlot} (${ds.durationMinutes}m)",
                                    fontSize = 11.sp,
                                    color = TextSecondary
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                                    if (ds.mentorId?.id == user._id && ds.status == "requested") {
                                        OutlinedButton(onClick = {
                                            scope.launch {
                                                apiClient.getApi().updateDoubtStatus(ds._id, UpdateDoubtStatusRequest("confirmed"))
                                                load()
                                            }
                                        }) { Text("Confirm", fontSize = 11.sp) }
                                    }
                                    if (ds.mentorId?.id == user._id && ds.status == "confirmed") {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    apiClient.getApi().updateDoubtStatus(ds._id, UpdateDoubtStatusRequest("completed"))
                                                    load()
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen)
                                        ) { Text("Mark Done", fontSize = 11.sp) }
                                    }
                                    if (ds.status == "completed" && ds.rating == null) {
                                        Button(
                                            onClick = { rateSessionTarget = ds },
                                            colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                                        ) {
                                            Icon(Icons.Rounded.Star, contentDescription = null, modifier = Modifier.size(14.dp))
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text("Rate 1-5 ★", fontSize = 11.sp)
                                        }
                                    } else if (ds.rating != null) {
                                        Text("Rated ${ds.rating}/5 ★", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = SuccessGreen)
                                    }
                                }
                            }
                        }

                        if (leaderboard.isNotEmpty()) {
                            item { Text("Mentor Recognition Leaderboard", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary) }
                            items(leaderboard.take(5), key = { "lb_${it._id}" }) { lm ->
                                EnterpriseCard {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(lm.fullName, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary)
                                        Text("★ ${String.format("%.1f", lm.avgRating)} (${lm.totalSessionsCompleted})", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = WarningAmber)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Log Time Dialog
    if (showLogTimeDialog) {
        var myTasks by remember { mutableStateOf<List<TaskDto>>(emptyList()) }
        var selectedTaskId by remember { mutableStateOf("") }
        var hours by remember { mutableStateOf("2.0") }
        var desc by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }

        LaunchedEffect(Unit) {
            runCatching {
                myTasks = apiClient.getApi().getTasks().data.orEmpty()
                if (myTasks.isNotEmpty()) selectedTaskId = myTasks.first()._id
            }
        }

        AlertDialog(
            onDismissRequest = { showLogTimeDialog = false },
            title = { Text("Log Work Hours", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Select Task: ${myTasks.find { it._id == selectedTaskId }?.key ?: "Loading..."}", fontSize = 12.sp, color = NavyPrimary)
                    Column(modifier = Modifier.heightIn(max = 120.dp)) {
                        myTasks.take(5).forEach { tk ->
                            TextButton(
                                onClick = { selectedTaskId = tk._id },
                                contentPadding = PaddingValues(vertical = 2.dp)
                            ) {
                                Text(
                                    "${if (tk._id == selectedTaskId) "● " else ""}${tk.key}: ${tk.title}",
                                    fontSize = 11.sp,
                                    color = if (tk._id == selectedTaskId) BlueAccent else TextPrimary
                                )
                            }
                        }
                    }
                    OutlinedTextField(
                        value = hours,
                        onValueChange = { hours = it },
                        label = { Text("Hours (0.25 - 24)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = desc,
                        onValueChange = { desc = it },
                        label = { Text("Work Summary (min 3 chars)") },
                        maxLines = 3
                    )
                    if (!err.isNullOrBlank()) Text(err!!, fontSize = 11.sp, color = DangerRed)
                }
            },
            confirmButton = {
                Button(
                    enabled = selectedTaskId.isNotBlank() && desc.trim().length >= 3,
                    onClick = {
                        scope.launch {
                            try {
                                apiClient.getApi().logTime(
                                    CreateTimesheetRequest(
                                        taskId = selectedTaskId,
                                        date = LocalDate.now().toString(),
                                        hoursLogged = hours.toDoubleOrNull() ?: 2.0,
                                        description = desc.trim()
                                    )
                                )
                                showLogTimeDialog = false
                                feedbackMsg = "Timesheet submitted for approval."
                                load()
                            } catch (e: Throwable) {
                                err = e.friendlyError()
                            }
                        }
                    }
                ) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showLogTimeDialog = false }) { Text("Cancel") } }
        )
    }

    // Apply Leave Dialog
    if (showApplyLeaveDialog) {
        var leaveType by remember { mutableStateOf("casual") }
        var startDate by remember { mutableStateOf(LocalDate.now().plusDays(1).toString()) }
        var endDate by remember { mutableStateOf(LocalDate.now().plusDays(1).toString()) }
        var reason by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showApplyLeaveDialog = false },
            title = { Text("Apply for Leave / WFH", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("wfh", "annual", "casual", "sick").forEach { lt ->
                            FilterChip(
                                selected = leaveType == lt,
                                onClick = { leaveType = lt },
                                label = { Text(if (lt == "wfh") "WFH" else lt, fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(value = startDate, onValueChange = { startDate = it }, label = { Text("Start Date (YYYY-MM-DD)") }, singleLine = true)
                    OutlinedTextField(value = endDate, onValueChange = { endDate = it }, label = { Text("End Date (YYYY-MM-DD)") }, singleLine = true)
                    OutlinedTextField(value = reason, onValueChange = { reason = it }, label = { Text("Reason") }, maxLines = 3)
                    if (!err.isNullOrBlank()) Text(err!!, fontSize = 11.sp, color = DangerRed)
                }
            },
            confirmButton = {
                Button(
                    enabled = reason.trim().length >= 3,
                    onClick = {
                        scope.launch {
                            try {
                                apiClient.getApi().requestLeave(CreateLeaveRequest(startDate.trim(), endDate.trim(), leaveType, reason.trim()))
                                showApplyLeaveDialog = false
                                feedbackMsg = "Leave request submitted."
                                load()
                            } catch (e: Throwable) {
                                err = e.friendlyError()
                            }
                        }
                    }
                ) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showApplyLeaveDialog = false }) { Text("Cancel") } }
        )
    }

    // Book Doubt Session Dialog
    if (bookMentorTarget != null) {
        val m = bookMentorTarget!!
        var topic by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        var slot by remember { mutableStateOf("16:00 - 16:30") }
        var err by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { bookMentorTarget = null },
            title = { Text("Book Session: ${m.fullName}", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = topic, onValueChange = { topic = it }, label = { Text("Doubt Topic") }, singleLine = true)
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("What do you need help with?") }, maxLines = 3)
                    OutlinedTextField(value = slot, onValueChange = { slot = it }, label = { Text("Time Slot") }, singleLine = true)
                    if (!err.isNullOrBlank()) Text(err!!, fontSize = 11.sp, color = DangerRed)
                }
            },
            confirmButton = {
                Button(
                    enabled = topic.trim().length >= 3 && desc.trim().length >= 5,
                    onClick = {
                        scope.launch {
                            try {
                                apiClient.getApi().bookDoubtSession(
                                    BookDoubtSessionRequest(
                                        mentorId = m._id,
                                        topic = topic.trim(),
                                        doubtDescription = desc.trim(),
                                        scheduledDate = LocalDate.now().toString(),
                                        timeSlot = slot.trim()
                                    )
                                )
                                bookMentorTarget = null
                                feedbackMsg = "Doubt session booked with ${m.fullName}."
                                load()
                            } catch (e: Throwable) {
                                err = e.friendlyError()
                            }
                        }
                    }
                ) { Text("Confirm Booking") }
            },
            dismissButton = { TextButton(onClick = { bookMentorTarget = null }) { Text("Cancel") } }
        )
    }

    // Rate Session 1-5 Stars Dialog
    if (rateSessionTarget != null) {
        val ds = rateSessionTarget!!
        var stars by remember { mutableStateOf(5) }
        var feedback by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { rateSessionTarget = null },
            title = { Text("Rate Mentor (${ds.mentorId?.label ?: ""})", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        (1..5).forEach { s ->
                            FilterChip(selected = stars == s, onClick = { stars = s }, label = { Text("$s ★") })
                        }
                    }
                    OutlinedTextField(value = feedback, onValueChange = { feedback = it }, label = { Text("Feedback (optional)") }, maxLines = 3)
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        runCatching {
                            apiClient.getApi().rateDoubtSession(ds._id, RateDoubtSessionRequest(stars, feedback.trim().ifBlank { null }))
                            rateSessionTarget = null
                            feedbackMsg = "Thank you! Rating ($stars ★) submitted."
                            load()
                        }
                    }
                }) { Text("Submit Rating") }
            },
            dismissButton = { TextButton(onClick = { rateSessionTarget = null }) { Text("Cancel") } }
        )
    }
}

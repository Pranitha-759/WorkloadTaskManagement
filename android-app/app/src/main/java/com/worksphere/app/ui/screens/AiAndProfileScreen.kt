package com.worksphere.app.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.data.local.SessionStore
import com.worksphere.app.data.model.*
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.EnterpriseCard
import com.worksphere.app.ui.components.StatusPill
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch

private data class ChatBubble(
    val isUser: Boolean,
    val text: String,
    val rebalanceAction: Triple<String, String, String>? = null, // taskId, assigneeId, label
)

@Composable
fun AiAndProfileScreen(
    user: UserDto,
    sessionStore: SessionStore,
    apiClient: ApiClient,
    onLoggedOut: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var activeTab by remember { mutableStateOf("ai") } // ai | notifications | profile

    // AI Chat State
    var messages by remember {
        mutableStateOf(
            listOf(
                ChatBubble(
                    false,
                    "Hi ${user.firstName.ifBlank { "there" }}! I'm your WorkSphere AI Copilot connected to live MongoDB tools. Ask about overloads, deadline risks, team availability, or propose workload rebalancing."
                )
            )
        )
    }
    var conversationId by remember { mutableStateOf<String?>(null) }
    var promptText by remember { mutableStateOf("") }
    var sendingAi by remember { mutableStateOf(false) }

    // Notifications State
    var notifications by remember { mutableStateOf<List<NotificationDto>>(emptyList()) }
    var showNewsDialog by remember { mutableStateOf(false) }
    var newsTitle by remember { mutableStateOf("") }
    var newsMessage by remember { mutableStateOf("") }
    var newsCategory by remember { mutableStateOf("Company News") }
    var postingNews by remember { mutableStateOf(false) }

    // Profile / Server State
    var serverUrl by remember { mutableStateOf(sessionStore.getApiBaseUrl()) }
    var statusNotice by remember { mutableStateOf<String?>(null) }
    var showChangePwd by remember { mutableStateOf(false) }

    LaunchedEffect(activeTab) {
        if (activeTab == "notifications") {
            runCatching { notifications = apiClient.getApi().getNotifications().data.orEmpty() }
        }
    }

    fun sendPrompt(text: String) {
        val clean = text.trim()
        if (clean.isBlank() || sendingAi) return
        promptText = ""
        messages = messages + ChatBubble(true, clean)
        scope.launch {
            sendingAi = true
            try {
                val res = apiClient.getApi().aiChat(AiChatRequest(clean, conversationId))
                if (res.success && res.data != null) {
                    conversationId = res.data.conversationId
                    // Detect proposeWorkloadRebalance payload for interactive execution
                    val rebalanceTool = res.data.toolCalls?.firstOrNull { it.name == "proposeWorkloadRebalance" }?.result
                    val proposal = (rebalanceTool?.get("proposal") as? Map<*, *>)
                    val taskObj = proposal?.get("task") as? Map<*, *>
                    val candObj = proposal?.get("recommendedCandidate") as? Map<*, *>
                    val taskId = taskObj?.get("_id")?.toString()
                    val candId = candObj?.get("employeeId")?.toString()
                    val actionTriple = if (!taskId.isNullOrBlank() && !candId.isNullOrBlank()) {
                        Triple(
                            taskId,
                            candId,
                            "Confirm Rebalance -> ${candObj["employeeName"] ?: "Candidate"}"
                        )
                    } else null

                    messages = messages + ChatBubble(false, res.data.reply, actionTriple)
                } else {
                    messages = messages + ChatBubble(false, res.message ?: "AI Copilot unavailable.")
                }
            } catch (e: Throwable) {
                messages = messages + ChatBubble(false, e.friendlyError())
            } finally {
                sendingAi = false
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("ai" to "AI Copilot", "notifications" to "Notifications", "profile" to "Profile & Server").forEach { (k, lbl) ->
                FilterChip(selected = activeTab == k, onClick = { activeTab = k }, label = { Text(lbl, fontSize = 11.sp) })
            }
        }
        Spacer(modifier = Modifier.height(8.dp))

        when (activeTab) {
            "ai" -> {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(
                        "Who is overloaded?",
                        "Show deadline risks",
                        "Who has capacity this week?",
                        "Leaves & holidays next 14 days"
                    ).forEach { q ->
                        AssistChip(onClick = { sendPrompt(q) }, label = { Text(q, fontSize = 11.sp) })
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(messages) { msg ->
                        EnterpriseCard(
                            containerColor = if (msg.isUser) InfoBg else SurfaceWhite,
                            borderColor = if (msg.isUser) BlueAccent.copy(alpha = 0.4f) else BorderGray
                        ) {
                            Text(
                                text = if (msg.isUser) "You" else "WorkSphere AI Copilot",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (msg.isUser) BlueAccent else NavyPrimary
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(msg.text, fontSize = 13.sp, color = TextPrimary)
                            if (msg.rebalanceAction != null) {
                                val (tId, cId, lbl) = msg.rebalanceAction
                                Spacer(modifier = Modifier.height(8.dp))
                                Button(
                                    onClick = {
                                        scope.launch {
                                            try {
                                                apiClient.getApi().executeRebalance(ExecuteRebalanceRequest(tId, cId))
                                                messages = messages + ChatBubble(false, "Rebalance executed and workload caches refreshed.")
                                            } catch (e: Throwable) {
                                                messages = messages + ChatBubble(false, e.friendlyError())
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen)
                                ) {
                                    Text(lbl, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                    if (sendingAi) {
                        item {
                            Text("Thinking with live WorkSphere data...", fontSize = 12.sp, color = TextSecondary)
                        }
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = promptText,
                        onValueChange = { promptText = it },
                        placeholder = { Text("Ask AI Copilot...") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    FilledIconButton(
                        onClick = { sendPrompt(promptText) },
                        enabled = !sendingAi && promptText.isNotBlank(),
                        colors = IconButtonDefaults.filledIconButtonColors(containerColor = NavyPrimary)
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", tint = SurfaceWhite)
                    }
                }
            }
            "notifications" -> {
                val canPostNews = user.role in listOf("admin", "manager", "lead", "visitor")
                val visibleNotifs = notifications.filterNot { it.title.startsWith("Security Alert:", ignoreCase = true) }

                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Work Alerts & News (${visibleNotifs.size})",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = NavyPrimary
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (canPostNews) {
                            TextButton(onClick = { showNewsDialog = true }) {
                                Text("+ Post News", fontSize = 12.sp, color = BlueAccent, fontWeight = FontWeight.SemiBold)
                            }
                        }
                        TextButton(onClick = {
                            scope.launch {
                                runCatching {
                                    apiClient.getApi().markAllNotificationsRead()
                                    notifications = apiClient.getApi().getNotifications().data.orEmpty()
                                }
                            }
                        }) { Text("Mark All Read", fontSize = 12.sp) }
                    }
                }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(visibleNotifs, key = { it._id }) { n ->
                        val (catLabel, catFg, catBg) = when (n.type) {
                            "announcement" -> Triple(n.metadata?.category ?: "Company News", BlueAccent, InfoBg)
                            "task_completed" -> Triple("Completed", SuccessGreen, SuccessBg)
                            "task_assigned" -> Triple("Assigned", BlueAccent, InfoBg)
                            "over_capacity", "workload_threshold" -> Triple("Capacity", WarningAmber, WarningBg)
                            "deadline_risk" -> Triple("Deadline", DangerRed, DangerBg)
                            "leave_status" -> Triple("Leave", WarningAmber, WarningBg)
                            "timesheet_status" -> Triple("Timesheet", SuccessGreen, SuccessBg)
                            else -> Triple("Update", TextSecondary, BgCanvas)
                        }
                        EnterpriseCard(
                            containerColor = if (n.isRead) SurfaceWhite else InfoBg,
                            onClick = {
                                scope.launch {
                                    runCatching {
                                        apiClient.getApi().markNotificationRead(n._id)
                                        notifications = notifications.map { if (it._id == n._id) it.copy(isRead = true) else it }
                                    }
                                }
                            }
                        ) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(n.title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyPrimary, modifier = Modifier.weight(1f))
                                Spacer(modifier = Modifier.width(6.dp))
                                StatusPill(catLabel, catFg, catBg)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(n.message, fontSize = 12.sp, color = TextPrimary)
                            if (!n.metadata?.postedByName.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    "By ${n.metadata?.postedByName}",
                                    fontSize = 11.sp,
                                    color = TextMuted
                                )
                            }
                        }
                    }
                }
                if (showNewsDialog) {
                    AlertDialog(
                        onDismissRequest = { showNewsDialog = false },
                        title = { Text("Publish Company News", fontWeight = FontWeight.Bold, fontSize = 16.sp) },
                        text = {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = newsTitle,
                                    onValueChange = { newsTitle = it },
                                    label = { Text("Headline") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = newsCategory,
                                    onValueChange = { newsCategory = it },
                                    label = { Text("Category (e.g. Company News, Policy Update)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = newsMessage,
                                    onValueChange = { newsMessage = it },
                                    label = { Text("Message to Employees") },
                                    minLines = 3,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        },
                        confirmButton = {
                            Button(
                                enabled = !postingNews && newsTitle.isNotBlank() && newsMessage.isNotBlank(),
                                onClick = {
                                    scope.launch {
                                        postingNews = true
                                        runCatching {
                                            apiClient.getApi().postAnnouncement(
                                                PostAnnouncementRequest(newsTitle.trim(), newsMessage.trim(), newsCategory.trim().ifBlank { "Company News" })
                                            )
                                            notifications = apiClient.getApi().getNotifications().data.orEmpty()
                                        }
                                        newsTitle = ""
                                        newsMessage = ""
                                        postingNews = false
                                        showNewsDialog = false
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = BlueAccent)
                            ) { Text(if (postingNews) "Publishing..." else "Publish") }
                        },
                        dismissButton = {
                            TextButton(onClick = { showNewsDialog = false }) { Text("Cancel") }
                        }
                    )
                }
            }
            else -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        EnterpriseCard {
                            Text(user.displayName, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                            Text(user.email, fontSize = 12.sp, color = TextSecondary)
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                StatusPill(user.role, BlueAccent, InfoBg)
                                StatusPill("${user.workingHoursPerDay ?: 8.5}h / Day", NavyPrimary, androidx.compose.ui.graphics.Color(0xFFF1F5F9))
                            }
                            if (!user.title.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Text("Title: ${user.title}", fontSize = 12.sp, color = TextSecondary)
                            }
                        }
                    }

                    item {
                        EnterpriseCard {
                            Text("Backend Connection URL", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                            Text("Emulator uses 10.0.2.2:5000. Physical phone on Wi-Fi uses your PC LAN IP.", fontSize = 11.sp, color = TextSecondary)
                            Spacer(modifier = Modifier.height(8.dp))
                            OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Spacer(modifier = Modifier.height(8.dp))
                            Button(
                                onClick = {
                                    sessionStore.setApiBaseUrl(serverUrl)
                                    apiClient.invalidate()
                                    serverUrl = sessionStore.getApiBaseUrl()
                                    statusNotice = "Updated Server URL to $serverUrl"
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = BlueAccent)
                            ) { Text("Save Server URL") }
                            if (!statusNotice.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(statusNotice!!, fontSize = 12.sp, color = SuccessGreen)
                            }
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            if (user.isVisitor != true) {
                                OutlinedButton(onClick = { showChangePwd = true }, modifier = Modifier.weight(1f)) {
                                    Text("Change Password", fontSize = 12.sp)
                                }
                            }
                            Button(
                                onClick = {
                                    sessionStore.clearSession()
                                    onLoggedOut()
                                },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = DangerRed)
                            ) { Text("Sign Out", fontSize = 12.sp) }
                        }
                    }
                }
            }
        }
    }

    if (showChangePwd) {
        var cur by remember { mutableStateOf("") }
        var nextPwd by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showChangePwd = false },
            title = { Text("Change Password", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = cur, onValueChange = { cur = it }, label = { Text("Current Password") }, visualTransformation = PasswordVisualTransformation())
                    OutlinedTextField(value = nextPwd, onValueChange = { nextPwd = it }, label = { Text("New Strong Password") }, visualTransformation = PasswordVisualTransformation())
                    if (!err.isNullOrBlank()) Text(err!!, fontSize = 11.sp, color = DangerRed)
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        try {
                            val r = apiClient.getApi().changePassword(ChangePasswordRequest(cur, nextPwd))
                            if (r.success) {
                                showChangePwd = false
                                statusNotice = "Password updated successfully."
                            } else {
                                err = r.message
                            }
                        } catch (e: Throwable) {
                            err = e.friendlyError()
                        }
                    }
                }) { Text("Update") }
            },
            dismissButton = { TextButton(onClick = { showChangePwd = false }) { Text("Cancel") } }
        )
    }
}

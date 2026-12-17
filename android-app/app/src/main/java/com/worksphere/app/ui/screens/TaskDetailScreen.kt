package com.worksphere.app.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.worksphere.app.data.model.*
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.*
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream
import java.time.LocalDate

@Composable
fun TaskDetailScreen(
    taskId: String,
    user: UserDto,
    apiClient: ApiClient,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var task by remember { mutableStateOf<TaskDto?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var actionFeedback by remember { mutableStateOf<String?>(null) }

    var showSmartAssign by remember { mutableStateOf(false) }
    var commentTargetStage by remember { mutableStateOf<TaskStageDto?>(null) }
    var showAddStageDialog by remember { mutableStateOf(false) }

    val canSmartAssign = user.role in setOf("admin", "manager", "lead", "visitor")

    val clearancePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        val curTask = task ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            readPickedAttachment(context, uri)
                .onSuccess { att ->
                    scope.launch {
                        try {
                            val res = apiClient.getApi().addTaskAttachment(curTask._id, att)
                            if (res.success && res.data != null) {
                                task = res.data
                                actionFeedback = "Attached clearance file \"${att.name}\"."
                            }
                        } catch (e: Throwable) {
                            actionFeedback = e.friendlyError()
                        }
                    }
                }
                .onFailure { e -> actionFeedback = e.message }
        }
    }

    fun loadTask() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                val res = apiClient.getApi().getTaskById(taskId)
                if (res.success && res.data != null) {
                    task = res.data
                } else {
                    errorMsg = res.message ?: "Task not found."
                }
            } catch (e: Throwable) {
                errorMsg = e.friendlyError()
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(taskId) { loadTask() }

    Column(modifier = Modifier.fillMaxSize().background(BgCanvas)) {
        // Top Header Bar
        Surface(color = SurfaceWhite, shadowElevation = 1.dp) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = NavyPrimary)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(task?.key ?: "Task Detail", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = BlueAccent)
                    Text(task?.title ?: "Loading...", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary, maxLines = 1)
                }
                if (canSmartAssign && task != null) {
                    FilledTonalButton(
                        onClick = { showSmartAssign = true },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Smart Assign", fontSize = 11.sp)
                    }
                }
            }
        }

        when {
            isLoading -> LoadingStateBox("Loading task stages & stakeholders...")
            !errorMsg.isNullOrBlank() -> Box(Modifier.padding(16.dp)) { ErrorBanner(errorMsg!!, onRetry = { loadTask() }) }
            task != null -> {
                val t = task!!
                val stages = t.stages.orEmpty().sortedBy { it.order }
                val doneCount = stages.count { it.status == "completed" }
                val prog = t.progress ?: if (stages.isNotEmpty()) (doneCount * 100) / stages.size else 0
                val nextPendingId = stages.firstOrNull { it.status != "completed" }?._id

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (!actionFeedback.isNullOrBlank()) {
                        item {
                            EnterpriseCard(containerColor = InfoBg, borderColor = BlueAccent.copy(alpha = 0.35f)) {
                                Text(actionFeedback!!, fontSize = 12.sp, color = NavyPrimary)
                            }
                        }
                    }

                    // Overview Card
                    item {
                        val (stFg, stBg) = taskStatusColors(t.status)
                        val (prFg, prBg) = priorityColors(t.priority)
                        EnterpriseCard {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                StatusPill(t.status, stFg, stBg)
                                StatusPill(t.priority, prFg, prBg)
                                StatusPill("${t.estimatedHours}h Est", NavyPrimary, Color(0xFFF1F5F9))
                            }
                            if (!t.description.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(t.description, fontSize = 13.sp, color = TextPrimary)
                            }
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                "Primary Assignee: ${t.assignee?.label ?: "Unassigned"} • Dept: ${t.department?.label ?: "-"}",
                                fontSize = 12.sp,
                                color = TextSecondary
                            )
                            Text(
                                "Due: ${t.dueDate?.take(10) ?: "N/A"} • Logged: ${t.actualHours ?: 0.0}h • Remaining: ${t.remainingHours ?: t.estimatedHours}h",
                                fontSize = 12.sp,
                                color = TextSecondary
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            StageProgressBar(progress = prog, completed = doneCount, total = stages.size)
                        }
                    }

                    // Task Clearance Files (PDF, Excel, Photos)
                    item {
                        ClearanceAttachmentsCard(
                            attachments = t.attachments.orEmpty(),
                            canManage = canSmartAssign,
                            onPickFile = { clearancePicker.launch(CLEARANCE_MIME_TYPES) },
                            onOpenFile = { att -> openAttachmentInDevice(context, att) },
                            onRemoveFile = { _, att ->
                                val attId = att._id ?: return@ClearanceAttachmentsCard
                                scope.launch {
                                    try {
                                        val res = apiClient.getApi().removeTaskAttachment(t._id, attId)
                                        if (res.success && res.data != null) {
                                            task = res.data
                                            actionFeedback = "Removed \"${att.name}\"."
                                        }
                                    } catch (e: Throwable) {
                                        actionFeedback = e.friendlyError()
                                    }
                                }
                            }
                        )
                    }

                    // Stage Stepper Section Header
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Stage-by-Stage Execution (${stages.size})", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                            TextButton(onClick = { showAddStageDialog = true }) {
                                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Text("Add Stage", fontSize = 12.sp)
                            }
                        }
                    }

                    // Each Stage Stepper Row + Comments
                    items(stages, key = { it._id.ifBlank { it.order.toString() } }) { stage ->
                        val isDone = stage.status == "completed"
                        val isNext = stage._id == nextPendingId

                        EnterpriseCard(
                            borderColor = when {
                                isDone -> SuccessGreen.copy(alpha = 0.45f)
                                isNext -> BlueAccent.copy(alpha = 0.6f)
                                else -> BorderGray
                            }
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                // Stepper Circle Indicator
                                Box(
                                    modifier = Modifier
                                        .size(28.dp)
                                        .clip(CircleShape)
                                        .background(if (isDone) SuccessGreen else if (isNext) InfoBg else Color(0xFFF1F5F9))
                                        .border(
                                            width = 2.dp,
                                            color = if (isDone) SuccessGreen else if (isNext) BlueAccent else TextMuted,
                                            shape = CircleShape
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (isDone) {
                                        Icon(Icons.Rounded.Check, contentDescription = "Done", tint = Color.White, modifier = Modifier.size(16.dp))
                                    } else {
                                        Box(
                                            modifier = Modifier
                                                .size(9.dp)
                                                .clip(CircleShape)
                                                .background(if (isNext) BlueAccent else TextMuted)
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.width(10.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Stage ${stage.order}: ${stage.title}",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = NavyPrimary
                                    )
                                    Text(
                                        text = "${stage.stakeholderRole ?: "Stakeholder"} • Owner: ${stage.assignee?.label ?: "Unassigned"}",
                                        fontSize = 11.sp,
                                        color = TextSecondary
                                    )
                                }
                                OutlinedButton(
                                    onClick = {
                                        scope.launch {
                                            try {
                                                val nextStatus = if (isDone) "pending" else "completed"
                                                val res = apiClient.getApi().toggleStage(
                                                    t._id,
                                                    stage._id,
                                                    ToggleStageRequest(status = nextStatus)
                                                )
                                                if (res.success && res.data != null) {
                                                    task = res.data
                                                    actionFeedback = "Stage \"${stage.title}\" marked ${if (nextStatus == "completed") "Done" else "Pending"}."
                                                }
                                            } catch (e: Throwable) {
                                                actionFeedback = e.friendlyError()
                                            }
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(if (isDone) "Undo" else "Mark Done", fontSize = 11.sp)
                                }
                            }

                            // Comments / Delay / Blocker Proof
                            val comments = stage.comments.orEmpty()
                            if (comments.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(10.dp))
                                HorizontalDivider(color = BorderGray)
                                Spacer(modifier = Modifier.height(8.dp))
                                comments.forEach { c ->
                                    val rType = c.reasonType ?: "update"
                                    val (rFg, rBg) = when (rType) {
                                        "blocker" -> DangerRed to DangerBg
                                        "delay" -> WarningAmber to WarningBg
                                        else -> BlueAccent to InfoBg
                                    }
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 4.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Color(0xFFF8FAFC))
                                            .padding(8.dp)
                                    ) {
                                        Row(
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(c.userId?.label ?: "Team Member", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary)
                                            StatusPill(rType, rFg, rBg)
                                        }
                                        if (!c.text.isNullOrBlank()) {
                                            Spacer(modifier = Modifier.height(4.dp))
                                            Text(c.text, fontSize = 12.sp, color = TextPrimary)
                                        }
                                        if (!c.imageUrl.isNullOrBlank()) {
                                            Spacer(modifier = Modifier.height(6.dp))
                                            AsyncImage(
                                                model = c.imageUrl,
                                                contentDescription = "Stage proof attachment",
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .height(140.dp)
                                                    .clip(RoundedCornerShape(6.dp))
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))
                            TextButton(
                                onClick = { commentTargetStage = stage },
                                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Icon(Icons.Rounded.Image, contentDescription = null, modifier = Modifier.size(14.dp), tint = BlueAccent)
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Add Note / Delay Proof Image", fontSize = 11.sp, color = BlueAccent)
                            }
                        }
                    }
                }
            }
        }
    }

    // Add Stage Comment / Proof Dialog
    if (commentTargetStage != null && task != null) {
        val stg = commentTargetStage!!
        var noteText by remember { mutableStateOf("") }
        var reasonType by remember { mutableStateOf("update") }
        var encodedImage by remember { mutableStateOf<String?>(null) }
        var sending by remember { mutableStateOf(false) }

        val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
            if (uri != null) {
                runCatching {
                    context.contentResolver.openInputStream(uri)?.use { stream ->
                        val bmp = BitmapFactory.decodeStream(stream)
                        val maxSide = 900
                        val ratio = minOf(maxSide.toFloat() / bmp.width, maxSide.toFloat() / bmp.height, 1f)
                        val scaled = Bitmap.createScaledBitmap(
                            bmp,
                            (bmp.width * ratio).toInt().coerceAtLeast(1),
                            (bmp.height * ratio).toInt().coerceAtLeast(1),
                            true
                        )
                        val out = ByteArrayOutputStream()
                        scaled.compress(Bitmap.CompressFormat.JPEG, 75, out)
                        encodedImage = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                    }
                }
            }
        }

        AlertDialog(
            onDismissRequest = { commentTargetStage = null },
            title = { Text("Stage Update: ${stg.title}", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("update", "delay", "blocker").forEach { rt ->
                            FilterChip(
                                selected = reasonType == rt,
                                onClick = { reasonType = rt },
                                label = { Text(rt.uppercase(), fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = noteText,
                        onValueChange = { noteText = it },
                        label = { Text("Explanation / Status Note") },
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(onClick = { picker.launch("image/*") }) {
                        Icon(Icons.Rounded.Image, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (encodedImage != null) "Screenshot Attached ✓" else "Attach Proof Screenshot", fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !sending && (noteText.isNotBlank() || encodedImage != null),
                    onClick = {
                        scope.launch {
                            sending = true
                            try {
                                val res = apiClient.getApi().addStageComment(
                                    task!!._id,
                                    stg._id,
                                    AddStageCommentRequest(noteText.trim(), reasonType, encodedImage)
                                )
                                if (res.success && res.data != null) {
                                    task = res.data
                                    commentTargetStage = null
                                }
                            } catch (e: Throwable) {
                                actionFeedback = e.friendlyError()
                            } finally {
                                sending = false
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                ) {
                    Text(if (sending) "Posting..." else "Post Note")
                }
            },
            dismissButton = { TextButton(onClick = { commentTargetStage = null }) { Text("Cancel") } }
        )
    }

    // Add Stage Dialog
    if (showAddStageDialog && task != null) {
        var stTitle by remember { mutableStateOf("") }
        var stRole by remember { mutableStateOf("Developer") }
        AlertDialog(
            onDismissRequest = { showAddStageDialog = false },
            title = { Text("Add Task Stage") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = stTitle, onValueChange = { stTitle = it }, label = { Text("Stage Title") }, singleLine = true)
                    OutlinedTextField(value = stRole, onValueChange = { stRole = it }, label = { Text("Stakeholder Role") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(
                    enabled = stTitle.isNotBlank(),
                    onClick = {
                        scope.launch {
                            try {
                                val res = apiClient.getApi().addStage(task!!._id, AddStageRequest(stTitle.trim(), stRole.trim()))
                                if (res.success && res.data != null) task = res.data
                                showAddStageDialog = false
                            } catch (e: Throwable) {
                                actionFeedback = e.friendlyError()
                            }
                        }
                    }
                ) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showAddStageDialog = false }) { Text("Cancel") } }
        )
    }

    // Smart Assign Recommendation Dialog
    if (showSmartAssign && task != null) {
        SmartAssignDialog(
            task = task!!,
            apiClient = apiClient,
            onDismiss = { showSmartAssign = false },
            onAssigned = { selectedName ->
                showSmartAssign = false
                actionFeedback = "Assigned task to $selectedName."
                loadTask()
            }
        )
    }
}

@Composable
private fun SmartAssignDialog(
    task: TaskDto,
    apiClient: ApiClient,
    onDismiss: () -> Unit,
    onAssigned: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var assignScope by remember { mutableStateOf("my_team") }
    var candidates by remember { mutableStateOf<List<SmartAssignCandidateDto>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var err by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(assignScope) {
        loading = true
        err = null
        try {
            val today = LocalDate.now()
            val skillInputs = task.requiredSkills.orEmpty()
                .mapNotNull { rs -> rs.skillId?.id?.takeIf { it.isNotBlank() }?.let { SkillInputDto(it, rs.minProficiency) } }
            val res = apiClient.getApi().recommendAssignees(
                SmartAssignRequest(
                    taskId = task._id,
                    taskTitle = task.title,
                    departmentId = task.department?.id?.ifBlank { null },
                    scope = assignScope,
                    requiredSkills = skillInputs,
                    priority = task.priority,
                    estimatedHours = task.estimatedHours.coerceAtLeast(1.0),
                    startDate = task.startDate?.take(10) ?: today.toString(),
                    dueDate = task.dueDate?.take(10) ?: today.plusDays(3).toString(),
                )
            )
            if (res.success && res.data != null) {
                candidates = res.data
            } else {
                err = res.message ?: "No candidates returned"
            }
        } catch (e: Throwable) {
            err = e.friendlyError()
        } finally {
            loading = false
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("4-Factor Smart Assign", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(
                        selected = assignScope == "my_team",
                        onClick = { assignScope = "my_team" },
                        label = { Text("My Team", fontSize = 11.sp) }
                    )
                    FilterChip(
                        selected = assignScope == "other_team",
                        onClick = { assignScope = "other_team" },
                        label = { Text("Another Team", fontSize = 11.sp) }
                    )
                }

                when {
                    loading -> LoadingStateBox("Scoring 40/35/15/10 fit...")
                    !err.isNullOrBlank() -> Text(err!!, fontSize = 12.sp, color = DangerRed)
                    candidates.isEmpty() -> Text("No matching candidates found for this scope.", fontSize = 12.sp, color = TextSecondary)
                    else -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        candidates.take(3).forEachIndexed { idx, cand ->
                            EnterpriseCard(
                                containerColor = if (idx == 0) SuccessBg else SurfaceWhite,
                                borderColor = if (idx == 0) SuccessGreen else BorderGray
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("#${idx + 1} ${cand.employeeName}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                                    Text("${cand.scores.compositeScore.toInt()}/100", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = BlueAccent)
                                }
                                Text("${cand.title ?: "Staff"} • ${cand.availableHours}h Free", fontSize = 11.sp, color = TextSecondary)
                                Text(
                                    "Skill ${cand.skillMatchPercentage.toInt()}% • Cap ${cand.scores.capacityScore.toInt()}% • Post-Util ${cand.postAssignmentUtilization.toInt()}%",
                                    fontSize = 11.sp,
                                    color = if (cand.isOverCapacityRisk) DangerRed else TextPrimary
                                )
                                if (!cand.explanation.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(3.dp))
                                    Text(cand.explanation, fontSize = 10.sp, color = TextSecondary)
                                }
                                Spacer(modifier = Modifier.height(6.dp))
                                Button(
                                    onClick = {
                                        scope.launch {
                                            try {
                                                val cRes = apiClient.getApi().confirmAssignment(
                                                    ConfirmAssignmentRequest(
                                                        taskId = task._id,
                                                        assigneeId = cand.employeeId,
                                                        wasSmartRecommended = idx == 0,
                                                        recommendationScore = cand.scores.compositeScore,
                                                        recommendationExplanation = cand.explanation,
                                                        reason = if (idx > 0) "Selected alternative rank #${idx + 1} on mobile" else null
                                                    )
                                                )
                                                if (cRes.success) onAssigned(cand.employeeName)
                                            } catch (e: Throwable) {
                                                err = e.friendlyError()
                                            }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    contentPadding = PaddingValues(vertical = 4.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = if (idx == 0) SuccessGreen else NavyPrimary)
                                ) {
                                    Text(if (idx == 0) "Assign Top Match" else "Assign Candidate", fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

package com.worksphere.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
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
fun TasksScreen(
    user: UserDto,
    apiClient: ApiClient,
    onOpenTask: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var tasks by remember { mutableStateOf<List<TaskDto>>(emptyList()) }
    var search by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("all") }
    var isLoading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }

    val canCreate = user.role in setOf("admin", "manager", "lead", "visitor")

    fun loadTasks() {
        scope.launch {
            isLoading = true
            errorMsg = null
            try {
                val res = apiClient.getApi().getTasks(
                    search = search.trim().ifBlank { null },
                    status = if (statusFilter == "all") null else statusFilter
                )
                if (res.success && res.data != null) {
                    tasks = res.data
                } else {
                    errorMsg = res.message ?: "Failed to load tasks."
                }
            } catch (e: Throwable) {
                errorMsg = e.friendlyError()
            } finally {
                isLoading = false
            }
        }
    }

    LaunchedEffect(statusFilter) { loadTasks() }

    Scaffold(
        containerColor = BgCanvas,
        floatingActionButton = {
            if (canCreate) {
                FloatingActionButton(
                    onClick = { showCreateDialog = true },
                    containerColor = BlueAccent,
                    contentColor = SurfaceWhite
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "New Task")
                }
            }
        }
    ) { inner ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(inner)
                .padding(horizontal = 16.dp, vertical = 12.dp)
        ) {
            Text("Task Board", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
            Text("Tap any task to inspect stage milestones, proof comments, or run Smart Assign.", fontSize = 12.sp, color = TextSecondary)
            Spacer(modifier = Modifier.height(10.dp))

            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search WS-101 or title...") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                trailingIcon = {
                    TextButton(onClick = { loadTasks() }) {
                        Text("Go", color = BlueAccent, fontWeight = FontWeight.SemiBold)
                    }
                },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    "all" to "All",
                    "todo" to "To Do",
                    "in_progress" to "In Progress",
                    "under_review" to "Review",
                    "blocked" to "Blocked",
                    "completed" to "Done",
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = statusFilter == key,
                        onClick = { statusFilter = key },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            when {
                isLoading -> LoadingStateBox("Loading tasks...")
                !errorMsg.isNullOrBlank() -> ErrorBanner(errorMsg!!, onRetry = { loadTasks() })
                tasks.isEmpty() -> EnterpriseCard {
                    Text("No tasks match your current filters.", fontSize = 13.sp, color = TextSecondary)
                }
                else -> LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 76.dp)
                ) {
                    items(tasks, key = { it._id }) { task ->
                        TaskSummaryCard(task = task, onClick = { onOpenTask(task._id) })
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateTaskDialog(
            apiClient = apiClient,
            onDismiss = { showCreateDialog = false },
            onCreated = { createdId ->
                showCreateDialog = false
                loadTasks()
                if (createdId.isNotBlank()) onOpenTask(createdId)
            }
        )
    }
}

@Composable
private fun CreateTaskDialog(
    apiClient: ApiClient,
    onDismiss: () -> Unit,
    onCreated: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var projects by remember { mutableStateOf<List<ProjectDto>>(emptyList()) }
    var departments by remember { mutableStateOf<List<DepartmentDto>>(emptyList()) }
    var selectedProjId by remember { mutableStateOf("") }
    var selectedDeptId by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf("medium") }
    var estHours by remember { mutableStateOf("8.5") }
    var draftAttachments by remember { mutableStateOf<List<TaskAttachmentDto>>(emptyList()) }
    var submitting by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    val docPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            readPickedAttachment(context, uri)
                .onSuccess { att -> draftAttachments = draftAttachments + att }
                .onFailure { e -> err = e.message }
        }
    }

    LaunchedEffect(Unit) {
        try {
            val api = apiClient.getApi()
            val pRes = api.getProjects()
            val dRes = api.getDepartments()
            projects = pRes.data.orEmpty()
            departments = dRes.data.orEmpty()
            if (projects.isNotEmpty()) selectedProjId = projects.first()._id
            if (departments.isNotEmpty()) selectedDeptId = departments.first()._id
        } catch (e: Throwable) {
            err = e.friendlyError()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create New Task", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Task Title") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") },
                    maxLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = estHours,
                        onValueChange = { estHours = it },
                        label = { Text("Est. Hours") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = priority,
                        onValueChange = { priority = it },
                        label = { Text("Priority") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                if (projects.isNotEmpty()) {
                    Text("Project: ${projects.find { it._id == selectedProjId }?.title ?: "Select"}", fontSize = 11.sp, color = TextSecondary)
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        projects.take(6).forEach { p ->
                            FilterChip(
                                selected = selectedProjId == p._id,
                                onClick = { selectedProjId = p._id },
                                label = { Text(p.key.ifBlank { p.title }, fontSize = 11.sp) }
                            )
                        }
                    }
                }
                if (departments.isNotEmpty()) {
                    Text("Department: ${departments.find { it._id == selectedDeptId }?.name ?: "Select"}", fontSize = 11.sp, color = TextSecondary)
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        departments.take(6).forEach { d ->
                            FilterChip(
                                selected = selectedDeptId == d._id,
                                onClick = { selectedDeptId = d._id },
                                label = { Text(d.name, fontSize = 11.sp) }
                            )
                        }
                    }
                }
                ClearanceAttachmentsCard(
                    attachments = draftAttachments,
                    canManage = true,
                    onPickFile = { docPicker.launch(CLEARANCE_MIME_TYPES) },
                    onOpenFile = { att -> openAttachmentInDevice(context, att) },
                    onRemoveFile = { idx, _ -> draftAttachments = draftAttachments.filterIndexed { i, _ -> i != idx } }
                )
                if (!err.isNullOrBlank()) {
                    Text(err!!, fontSize = 11.sp, color = DangerRed)
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !submitting && title.trim().length >= 3 && selectedProjId.isNotBlank() && selectedDeptId.isNotBlank(),
                onClick = {
                    scope.launch {
                        submitting = true
                        err = null
                        try {
                            val today = LocalDate.now()
                            val due = today.plusDays(4)
                            val res = apiClient.getApi().createTask(
                                CreateTaskRequest(
                                    title = title.trim(),
                                    description = description.trim().ifBlank { null },
                                    project = selectedProjId,
                                    department = selectedDeptId,
                                    priority = priority.trim().lowercase().ifBlank { "medium" },
                                    estimatedHours = estHours.toDoubleOrNull() ?: 8.5,
                                    attachments = draftAttachments.takeIf { it.isNotEmpty() },
                                    startDate = today.toString(),
                                    dueDate = due.toString(),
                                )
                            )
                            if (res.success) {
                                onCreated(res.data?._id ?: "")
                            } else {
                                err = res.message ?: "Could not create task"
                            }
                        } catch (e: Throwable) {
                            err = e.friendlyError()
                        } finally {
                            submitting = false
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
            ) {
                Text(if (submitting) "Creating..." else "Create Task")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

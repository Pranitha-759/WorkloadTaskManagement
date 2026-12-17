package com.worksphere.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.data.local.SessionStore
import com.worksphere.app.data.model.UserDto
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.ui.components.StatusPill
import com.worksphere.app.ui.screens.*
import com.worksphere.app.ui.theme.*

private enum class NavSection(val label: String, val icon: ImageVector) {
    HOME("Home", Icons.Rounded.Dashboard),
    TASKS("Tasks", Icons.Rounded.TaskAlt),
    WORKLOAD("Workload", Icons.Rounded.GridView),
    OPS("Ops", Icons.Rounded.Schedule),
    AI_ME("AI & Me", Icons.Rounded.AutoAwesome),
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val sessionStore = SessionStore(applicationContext)
        val apiClient = ApiClient(sessionStore)

        setContent {
            WorkSphereTheme {
                var currentUser by remember {
                    mutableStateOf(
                        if (!sessionStore.getToken().isNullOrBlank()) sessionStore.getUser() else null
                    )
                }

                // Refresh /auth/me silently on app start if token present
                LaunchedEffect(Unit) {
                    if (!sessionStore.getToken().isNullOrBlank()) {
                        runCatching {
                            val me = apiClient.getApi().getMe()
                            if (me.success && me.data != null) {
                                sessionStore.updateUser(me.data)
                                currentUser = me.data
                            }
                        }
                    }
                }

                if (currentUser == null) {
                    LoginScreen(
                        sessionStore = sessionStore,
                        apiClient = apiClient,
                        onLoginComplete = { user -> currentUser = user }
                    )
                } else {
                    WorkSphereAppShell(
                        user = currentUser!!,
                        sessionStore = sessionStore,
                        apiClient = apiClient,
                        onLoggedOut = { currentUser = null }
                    )
                }
            }
        }
    }
}

@Composable
private fun WorkSphereAppShell(
    user: UserDto,
    sessionStore: SessionStore,
    apiClient: ApiClient,
    onLoggedOut: () -> Unit,
) {
    var activeSection by remember { mutableStateOf(NavSection.HOME) }
    var selectedTaskId by remember { mutableStateOf<String?>(null) }

    if (selectedTaskId != null) {
        TaskDetailScreen(
            taskId = selectedTaskId!!,
            user = user,
            apiClient = apiClient,
            onBack = { selectedTaskId = null }
        )
        return
    }

    Scaffold(
        containerColor = BgCanvas,
        topBar = {
            Surface(color = NavyPrimary, shadowElevation = 2.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Image(
                            painter = painterResource(id = R.drawable.pw_logo),
                            contentDescription = "PW Logo",
                            modifier = Modifier
                                .size(30.dp)
                                .clip(RoundedCornerShape(6.dp))
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text("WorkSphere", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = SurfaceWhite)
                            Text("Workload Task Management", fontSize = 10.sp, color = SurfaceWhite.copy(alpha = 0.75f))
                        }
                    }
                    StatusPill(text = user.role, fg = SurfaceWhite, bg = BlueAccent)
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = SurfaceWhite, tonalElevation = 4.dp) {
                NavSection.entries.forEach { sec ->
                    NavigationBarItem(
                        selected = activeSection == sec,
                        onClick = { activeSection = sec },
                        icon = { Icon(sec.icon, contentDescription = sec.label) },
                        label = { Text(sec.label, fontSize = 10.sp, fontWeight = FontWeight.Medium) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = BlueAccent,
                            selectedTextColor = BlueAccent,
                            indicatorColor = InfoBg,
                            unselectedIconColor = TextSecondary,
                            unselectedTextColor = TextSecondary
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            when (activeSection) {
                NavSection.HOME -> DashboardScreen(
                    user = user,
                    apiClient = apiClient,
                    onOpenTask = { id -> selectedTaskId = id },
                    onGoWorkload = { activeSection = NavSection.WORKLOAD },
                    onGoTasks = { activeSection = NavSection.TASKS }
                )
                NavSection.TASKS -> TasksScreen(
                    user = user,
                    apiClient = apiClient,
                    onOpenTask = { id -> selectedTaskId = id }
                )
                NavSection.WORKLOAD -> WorkloadScreen(
                    apiClient = apiClient,
                    onOpenTask = { id -> selectedTaskId = id }
                )
                NavSection.OPS -> OperationsHubScreen(
                    user = user,
                    apiClient = apiClient
                )
                NavSection.AI_ME -> AiAndProfileScreen(
                    user = user,
                    sessionStore = sessionStore,
                    apiClient = apiClient,
                    onLoggedOut = onLoggedOut
                )
            }
        }
    }
}

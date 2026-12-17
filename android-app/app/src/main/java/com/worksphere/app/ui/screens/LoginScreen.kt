package com.worksphere.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.worksphere.app.R
import com.worksphere.app.data.local.SessionStore
import com.worksphere.app.data.model.*
import com.worksphere.app.data.remote.ApiClient
import com.worksphere.app.data.remote.friendlyError
import com.worksphere.app.ui.components.EnterpriseCard
import com.worksphere.app.ui.components.ErrorBanner
import com.worksphere.app.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
    sessionStore: SessionStore,
    apiClient: ApiClient,
    onLoginComplete: (UserDto) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf("team") } // "team" | "visitor"

    // Team Sign-in fields
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }

    // Visitor fields
    var visitorName by remember { mutableStateOf("") }
    var visitorEmail by remember { mutableStateOf("") }

    // OTP challenge state
    var otpChallenge by remember { mutableStateOf<OtpChallengeDto?>(null) }
    var otpCode by remember { mutableStateOf("") }

    // Forced Password Upgrade dialog
    var pendingUpgradeSession by remember { mutableStateOf<AuthSessionDto?>(null) }
    var newStrongPassword by remember { mutableStateOf("") }

    // Server URL Editor
    var showServerBox by remember { mutableStateOf(false) }
    var serverInput by remember { mutableStateOf(sessionStore.getApiBaseUrl()) }
    var serverSavedMsg by remember { mutableStateOf<String?>(null) }

    var isLoading by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var infoMsg by remember { mutableStateOf<String?>(null) }

    fun finishAuth(session: AuthSessionDto) {
        sessionStore.saveSession(session.token, session.user)
        if (session.user.mustChangePassword == true && mode == "team") {
            pendingUpgradeSession = session
        } else {
            onLoginComplete(session.user)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgCanvas)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(modifier = Modifier.height(16.dp))

        // Brand Header
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth()
        ) {
            Image(
                painter = painterResource(id = R.drawable.pw_logo),
                contentDescription = "WorkSphere PW Logo",
                modifier = Modifier
                    .size(46.dp)
                    .clip(RoundedCornerShape(10.dp))
            )
            Spacer(modifier = Modifier.width(12.dp))
            Column {
                Text(
                    text = "WorkSphere",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyPrimary
                )
                Text(
                    text = "Workload Task Management • Mobile",
                    fontSize = 12.sp,
                    color = TextSecondary
                )
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        // Mode Switcher Tabs: Team Sign In | Visitor Access
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFFE2E8F0))
                .padding(4.dp)
        ) {
            listOf("team" to "Team Sign In", "visitor" to "Visitor Access").forEach { (key, label) ->
                val selected = mode == key
                Surface(
                    onClick = {
                        mode = key
                        otpChallenge = null
                        otpCode = ""
                        errorMsg = null
                        infoMsg = null
                    },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(8.dp),
                    color = if (selected) SurfaceWhite else Color.Transparent,
                ) {
                    Box(
                        modifier = Modifier.padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = label,
                            fontSize = 13.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                            color = if (selected) NavyPrimary else TextSecondary
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        if (!errorMsg.isNullOrBlank()) {
            ErrorBanner(message = errorMsg!!)
            Spacer(modifier = Modifier.height(12.dp))
        }

        if (!infoMsg.isNullOrBlank()) {
            EnterpriseCard(containerColor = InfoBg, borderColor = BlueAccent.copy(alpha = 0.35f)) {
                Text(infoMsg!!, fontSize = 12.sp, color = NavyPrimary)
            }
            Spacer(modifier = Modifier.height(12.dp))
        }

        EnterpriseCard {
            if (otpChallenge == null) {
                if (mode == "team") {
                    Text("Sign in to your workspace", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                    Text("Enter your work email & password. A 6-digit OTP will be sent to verify.", fontSize = 12.sp, color = TextSecondary)
                    Spacer(modifier = Modifier.height(14.dp))

                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it },
                        label = { Text("Work Email") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        singleLine = true,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                Icon(
                                    imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                    contentDescription = "Toggle password"
                                )
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(16.dp))

                    Button(
                        onClick = {
                            errorMsg = null
                            infoMsg = null
                            if (email.isBlank() || password.length < 6) {
                                errorMsg = "Enter a valid work email and password (min 6 chars)."
                                return@Button
                            }
                            scope.launch {
                                isLoading = true
                                try {
                                    val res = apiClient.getApi().loginWithOtp(LoginRequest(email.trim(), password))
                                    if (res.success && res.data != null) {
                                        otpChallenge = res.data
                                        infoMsg = "6-digit OTP sent to ${res.data.maskedEmail ?: email}"
                                    } else {
                                        errorMsg = res.message ?: "Sign in failed."
                                    }
                                } catch (e: Throwable) {
                                    errorMsg = e.friendlyError()
                                } finally {
                                    isLoading = false
                                }
                            }
                        },
                        enabled = !isLoading,
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                    ) {
                        if (isLoading) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Text("Send Verification OTP", fontWeight = FontWeight.SemiBold)
                        }
                    }
                } else {
                    Text("Visitor Showcase Access", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                    Text("Receive a passwordless email OTP for a 4-hour read-only evaluation across dashboards.", fontSize = 12.sp, color = TextSecondary)
                    Spacer(modifier = Modifier.height(14.dp))

                    OutlinedTextField(
                        value = visitorName,
                        onValueChange = { visitorName = it },
                        label = { Text("Your Name (Optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = visitorEmail,
                        onValueChange = { visitorEmail = it },
                        label = { Text("Email Address") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(16.dp))

                    Button(
                        onClick = {
                            errorMsg = null
                            infoMsg = null
                            if (visitorEmail.isBlank() || !visitorEmail.contains("@")) {
                                errorMsg = "Please enter a valid email address."
                                return@Button
                            }
                            scope.launch {
                                isLoading = true
                                try {
                                    val res = apiClient.getApi().requestVisitorOtp(
                                        VisitorOtpRequest(visitorEmail.trim(), visitorName.trim().ifBlank { null })
                                    )
                                    if (res.success && res.data != null) {
                                        otpChallenge = res.data
                                        infoMsg = "Visitor OTP sent to ${res.data.maskedContact ?: visitorEmail}"
                                    } else {
                                        errorMsg = res.message ?: "Failed to request visitor OTP."
                                    }
                                } catch (e: Throwable) {
                                    errorMsg = e.friendlyError()
                                } finally {
                                    isLoading = false
                                }
                            }
                        },
                        enabled = !isLoading,
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = BlueAccent)
                    ) {
                        if (isLoading) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Text("Send Visitor OTP", fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            } else {
                // OTP Verification Step
                val challenge = otpChallenge!!
                Text("Verify 6-Digit Email OTP", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
                Text(
                    "Code sent to ${challenge.maskedEmail ?: challenge.maskedContact ?: "your email"} (valid for 5 min).",
                    fontSize = 12.sp,
                    color = TextSecondary
                )
                Spacer(modifier = Modifier.height(14.dp))

                OutlinedTextField(
                    value = otpCode,
                    onValueChange = { if (it.length <= 6) otpCode = it.filter { c -> c.isDigit() } },
                    label = { Text("6-Digit Verification Code") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(14.dp))

                Button(
                    onClick = {
                        errorMsg = null
                        if (otpCode.length != 6) {
                            errorMsg = "Enter the 6-digit OTP code."
                            return@Button
                        }
                        scope.launch {
                            isLoading = true
                            try {
                                val api = apiClient.getApi()
                                val res = if (mode == "team") {
                                    api.verifyOtp(VerifyOtpRequest(challenge.otpToken, otpCode))
                                } else {
                                    api.verifyVisitorOtp(VerifyOtpRequest(challenge.otpToken, otpCode))
                                }
                                if (res.success && res.data != null) {
                                    finishAuth(res.data)
                                } else {
                                    errorMsg = res.message ?: "OTP verification failed."
                                }
                            } catch (e: Throwable) {
                                errorMsg = e.friendlyError()
                            } finally {
                                isLoading = false
                            }
                        }
                    },
                    enabled = !isLoading,
                    modifier = Modifier.fillMaxWidth().height(46.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                    } else {
                        Text("Verify & Open Workspace", fontWeight = FontWeight.SemiBold)
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    TextButton(onClick = { otpChallenge = null; otpCode = ""; errorMsg = null }) {
                        Text("Back", color = TextSecondary)
                    }
                    if (mode == "team") {
                        TextButton(onClick = {
                            scope.launch {
                                try {
                                    val r = apiClient.getApi().resendOtp(ResendOtpRequest(challenge.otpToken))
                                    if (r.success && r.data != null) {
                                        otpChallenge = r.data
                                        infoMsg = "New OTP dispatched."
                                    }
                                } catch (e: Throwable) {
                                    errorMsg = e.friendlyError()
                                }
                            }
                        }) {
                            Text("Resend OTP", color = BlueAccent)
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Server Connection Toggle (Emulator 10.0.2.2 vs Real Phone LAN IP)
        TextButton(onClick = { showServerBox = !showServerBox }) {
            Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(16.dp), tint = TextSecondary)
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = if (showServerBox) "Hide Backend Server URL" else "Backend Server: ${sessionStore.getApiBaseUrl().removeSuffix("/")}",
                fontSize = 11.sp,
                color = TextSecondary
            )
        }

        if (showServerBox) {
            EnterpriseCard {
                Text("Backend API URL", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NavyPrimary)
                Text(
                    "Use http://10.0.2.2:5000/api/v1/ for Android Emulator, or http://<Your-PC-IP>:5000/api/v1/ on a physical phone on Wi-Fi.",
                    fontSize = 11.sp,
                    color = TextSecondary
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = serverInput,
                    onValueChange = { serverInput = it; serverSavedMsg = null },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { serverInput = "http://10.0.2.2:5000/api/v1/" },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Emulator", fontSize = 11.sp)
                    }
                    Button(
                        onClick = {
                            sessionStore.setApiBaseUrl(serverInput)
                            apiClient.invalidate()
                            serverInput = sessionStore.getApiBaseUrl()
                            serverSavedMsg = "Saved: $serverInput"
                        },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = BlueAccent)
                    ) {
                        Text("Save URL", fontSize = 11.sp)
                    }
                }
                if (!serverSavedMsg.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(serverSavedMsg!!, fontSize = 11.sp, color = SuccessGreen)
                }
            }
        }
    }

    // Forced Strong Password Upgrade Dialog on First Login
    if (pendingUpgradeSession != null) {
        var upgradeError by remember { mutableStateOf<String?>(null) }
        AlertDialog(
            onDismissRequest = {},
            title = { Text("Create Strong Password", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text(
                        "First-time security policy requires upgrading your temporary password (8+ chars, uppercase, lowercase, number, and symbol).",
                        fontSize = 12.sp,
                        color = TextSecondary
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = newStrongPassword,
                        onValueChange = { newStrongPassword = it },
                        label = { Text("New Strong Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (!upgradeError.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(upgradeError!!, fontSize = 11.sp, color = DangerRed)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            try {
                                val res = apiClient.getApi().changePassword(
                                    ChangePasswordRequest(password, newStrongPassword)
                                )
                                if (res.success) {
                                    val updated = pendingUpgradeSession!!.user.copy(mustChangePassword = false)
                                    sessionStore.updateUser(updated)
                                    pendingUpgradeSession = null
                                    onLoginComplete(updated)
                                } else {
                                    upgradeError = res.message ?: "Could not update password"
                                }
                            } catch (e: Throwable) {
                                upgradeError = e.friendlyError()
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                ) {
                    Text("Update Password")
                }
            }
        )
    }
}

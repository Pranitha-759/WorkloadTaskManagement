package com.worksphere.app.data.model

import com.google.gson.JsonDeserializationContext
import com.google.gson.JsonDeserializer
import com.google.gson.JsonElement
import com.google.gson.annotations.JsonAdapter
import java.lang.reflect.Type

/**
 * Handles MongoDB ObjectId fields that may arrive as either a String ID
 * or a populated sub-document ({ _id, firstName, lastName, name, title, key }).
 */
@JsonAdapter(NamedRefDeserializer::class)
data class NamedRef(
    val id: String = "",
    val label: String = "",
    val title: String? = null,
    val email: String? = null,
    val role: String? = null,
    val key: String? = null,
    val category: String? = null,
)

class NamedRefDeserializer : JsonDeserializer<NamedRef> {
    override fun deserialize(
        json: JsonElement?,
        typeOfT: Type?,
        context: JsonDeserializationContext?
    ): NamedRef {
        if (json == null || json.isJsonNull) return NamedRef()
        if (json.isJsonPrimitive) {
            val s = json.asString
            return NamedRef(id = s, label = s)
        }
        if (json.isJsonObject) {
            val obj = json.asJsonObject
            val id = obj.get("_id")?.takeIf { !it.isJsonNull }?.asString
                ?: obj.get("id")?.takeIf { !it.isJsonNull }?.asString
                ?: ""
            val fullName = obj.get("fullName")?.takeIf { !it.isJsonNull }?.asString
            val first = obj.get("firstName")?.takeIf { !it.isJsonNull }?.asString
            val last = obj.get("lastName")?.takeIf { !it.isJsonNull }?.asString
            val combinedName = listOfNotNull(first, last).joinToString(" ").trim()
            val name = obj.get("name")?.takeIf { !it.isJsonNull }?.asString
            val title = obj.get("title")?.takeIf { !it.isJsonNull }?.asString
            val email = obj.get("email")?.takeIf { !it.isJsonNull }?.asString
            val role = obj.get("role")?.takeIf { !it.isJsonNull }?.asString
            val key = obj.get("key")?.takeIf { !it.isJsonNull }?.asString
            val category = obj.get("category")?.takeIf { !it.isJsonNull }?.asString
            val label = when {
                !fullName.isNullOrBlank() -> fullName
                combinedName.isNotBlank() -> combinedName
                !name.isNullOrBlank() -> name
                !title.isNullOrBlank() -> title
                !key.isNullOrBlank() -> key
                !email.isNullOrBlank() -> email
                else -> id
            }
            return NamedRef(id, label, title, email, role, key, category)
        }
        return NamedRef()
    }
}

data class ApiResponse<T>(
    val success: Boolean = false,
    val message: String? = null,
    val data: T? = null,
    val count: Int? = null,
    val total: Int? = null,
    val role: String? = null,
    val scope: String? = null,
)

data class UserDto(
    val _id: String = "",
    val firstName: String = "",
    val lastName: String = "",
    val email: String = "",
    val role: String = "employee",
    val title: String? = null,
    val departmentId: NamedRef? = null,
    val centreId: NamedRef? = null,
    val workingHoursPerDay: Double? = 8.5,
    val mustChangePassword: Boolean? = false,
    val isVisitor: Boolean? = false,
    val availableForDoubts: Boolean? = false,
) {
    val displayName: String get() = "$firstName $lastName".trim().ifBlank { email }
}

// ---------- Auth ----------
data class LoginRequest(val email: String, val password: String)
data class VerifyOtpRequest(val otpToken: String, val otp: String)
data class ResendOtpRequest(val otpToken: String)
data class VisitorOtpRequest(val contact: String, val name: String? = null)
data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

data class OtpChallengeDto(
    val requiresOtp: Boolean = true,
    val otpToken: String = "",
    val maskedEmail: String? = null,
    val maskedContact: String? = null,
    val expiresInSeconds: Int = 300,
)

data class AuthSessionDto(
    val token: String = "",
    val refreshToken: String? = null,
    val user: UserDto = UserDto(),
)

// ---------- Dashboard ----------
data class DashboardStatsResponse(
    val success: Boolean = false,
    val role: String? = null,
    val readOnly: Boolean? = null,
    val data: DashboardDataDto? = null,
)

data class DashboardDataDto(
    val overview: Map<String, Any?>? = null,
    val recentTasks: List<TaskDto>? = null,
    val upcomingDeadlines: List<TaskDto>? = null,
    val activeTasks: List<TaskDto>? = null,
    val blockedTasks: List<TaskDto>? = null,
    val myTasks: List<TaskDto>? = null,
    val projects: List<ProjectDto>? = null,
)

// ---------- Tasks & Stages ----------
data class StageCommentDto(
    val _id: String? = null,
    val userId: NamedRef? = null,
    val text: String? = null,
    val imageUrl: String? = null,
    val reasonType: String? = "update",
    val createdAt: String? = null,
)

data class TaskStageDto(
    val _id: String = "",
    val title: String = "",
    val order: Int = 1,
    val status: String = "pending",
    val stakeholderRole: String? = null,
    val assignee: NamedRef? = null,
    val completedAt: String? = null,
    val completedBy: NamedRef? = null,
    val comments: List<StageCommentDto>? = emptyList(),
)

data class TaskAttachmentDto(
    val _id: String? = null,
    val name: String = "",
    val url: String = "",
    val mimeType: String? = null,
    val fileType: String? = null,
    val size: Long = 0,
    val uploadedAt: String? = null,
)

data class RequiredSkillDto(
    val skillId: NamedRef? = null,
    val minProficiency: Int = 3,
)

data class TaskDto(
    val _id: String = "",
    val key: String = "",
    val title: String = "",
    val description: String? = null,
    val status: String = "todo",
    val priority: String = "medium",
    val estimatedHours: Double = 8.0,
    val remainingHours: Double? = null,
    val actualHours: Double? = 0.0,
    val startDate: String? = null,
    val dueDate: String? = null,
    val progress: Int? = 0,
    val assignee: NamedRef? = null,
    val creator: NamedRef? = null,
    val project: NamedRef? = null,
    val department: NamedRef? = null,
    val team: NamedRef? = null,
    val requiredSkills: List<RequiredSkillDto>? = emptyList(),
    val stages: List<TaskStageDto>? = emptyList(),
    val attachments: List<TaskAttachmentDto>? = emptyList(),
)

data class CreateTaskRequest(
    val title: String,
    val description: String?,
    val project: String,
    val department: String,
    val assignee: String? = null,
    val priority: String = "medium",
    val status: String = "todo",
    val estimatedHours: Double = 8.5,
    val attachments: List<TaskAttachmentDto>? = null,
    val startDate: String,
    val dueDate: String,
)

data class ToggleStageRequest(
    val status: String? = null,
    val assignee: String? = null,
    val stakeholderRole: String? = null,
)

data class AddStageRequest(
    val title: String,
    val stakeholderRole: String? = "Contributor",
)

data class AddStageCommentRequest(
    val text: String = "",
    val reasonType: String = "update",
    val imageUrl: String? = null,
)

// ---------- Smart Assign ----------
data class SmartAssignRequest(
    val taskId: String? = null,
    val taskTitle: String,
    val departmentId: String? = null,
    val scope: String = "my_team",
    val requiredSkills: List<SkillInputDto> = emptyList(),
    val priority: String = "medium",
    val estimatedHours: Double = 8.5,
    val startDate: String,
    val dueDate: String,
)

data class SkillInputDto(val skillId: String, val minProficiency: Int = 3)

data class SmartScoresDto(
    val skillMatchScore: Double = 0.0,
    val capacityScore: Double = 0.0,
    val availabilityScore: Double = 0.0,
    val prioritySuitability: Double = 0.0,
    val compositeScore: Double = 0.0,
)

data class SmartAssignCandidateDto(
    val employeeId: String = "",
    val employeeName: String = "",
    val title: String? = null,
    val teamName: String? = null,
    val managerName: String? = null,
    val specialization: String? = null,
    val skillMatchPercentage: Double = 0.0,
    val currentUtilization: Double = 0.0,
    val availableHours: Double = 0.0,
    val postAssignmentUtilization: Double = 0.0,
    val scores: SmartScoresDto = SmartScoresDto(),
    val rank: Int = 1,
    val explanation: String? = null,
    val isOverCapacityRisk: Boolean = false,
)

data class ConfirmAssignmentRequest(
    val taskId: String,
    val assigneeId: String,
    val wasSmartRecommended: Boolean,
    val recommendationScore: Double? = null,
    val recommendationExplanation: String? = null,
    val reason: String? = null,
)

// ---------- Workload & Heatmap ----------
data class HeatmapTaskMiniDto(
    val _id: String = "",
    val title: String = "",
    val key: String = "",
    val priority: String = "",
    val status: String = "",
    val dueDate: String = "",
)

data class HeatmapCellDto(
    val date: String = "",
    val dayOfWeek: Int = 0,
    val scheduledHours: Double = 0.0,
    val availableCapacityHours: Double = 0.0,
    val plannedHours: Double = 0.0,
    val utilizationPercentage: Double = 0.0,
    val workloadLevel: String = "underutilized",
    val holiday: String? = null,
    val leave: String? = null,
    val tasksCount: Int = 0,
    val tasks: List<HeatmapTaskMiniDto> = emptyList(),
)

data class HeatmapRowDto(
    val employeeId: String = "",
    val employeeName: String = "",
    val title: String? = null,
    val departmentName: String? = null,
    val weeklyAverageUtilization: Double = 0.0,
    val workloadLevel: String = "underutilized",
    val cells: List<HeatmapCellDto> = emptyList(),
)

data class HeatmapSummaryDto(
    val totalEmployees: Int = 0,
    val averageUtilization: Double = 0.0,
    val underutilizedCount: Int = 0,
    val balancedCount: Int = 0,
    val nearCapacityCount: Int = 0,
    val overloadedCount: Int = 0,
    val daysCount: Int? = 14,
)

data class HeatmapDataDto(
    val rows: List<HeatmapRowDto> = emptyList(),
    val summary: HeatmapSummaryDto = HeatmapSummaryDto(),
)

data class TeamWorkloadMetricsDto(
    val memberCount: Int = 0,
    val activeTasksCount: Int = 0,
    val overdueTasksCount: Int = 0,
    val averageUtilization: Double = 0.0,
    val totalCapacityHours: Double = 0.0,
    val totalPlannedHours: Double = 0.0,
    val workloadLevel: String = "underutilized",
)

data class TeamWorkloadDto(
    val teamId: String = "",
    val teamName: String = "",
    val departmentName: String = "",
    val metrics: TeamWorkloadMetricsDto = TeamWorkloadMetricsDto(),
)

data class AlertsSummaryDto(
    val totalAlerts: Int = 0,
    val overloadedStaff: List<Map<String, Any?>> = emptyList(),
    val overdueTasks: List<TaskDto> = emptyList(),
    val dueWithin48hTasks: List<TaskDto> = emptyList(),
    val blockedTasks: List<TaskDto> = emptyList(),
)

// ---------- Timesheets, Leaves & Holidays ----------
data class TimesheetDto(
    val _id: String = "",
    val employeeId: NamedRef? = null,
    val taskId: NamedRef? = null,
    val date: String = "",
    val hoursLogged: Double = 0.0,
    val description: String = "",
    val status: String = "submitted",
    val reviewComment: String? = null,
)

data class CreateTimesheetRequest(
    val taskId: String,
    val date: String,
    val hoursLogged: Double,
    val description: String,
)

data class ReviewDecisionRequest(val comment: String? = null)

data class LeaveDto(
    val _id: String = "",
    val employeeId: NamedRef? = null,
    val leaveType: String = "annual",
    val startDate: String = "",
    val endDate: String = "",
    val totalDays: Double? = 1.0,
    val hoursDeducted: Double? = 8.5,
    val reason: String = "",
    val status: String = "pending",
)

data class CreateLeaveRequest(
    val startDate: String,
    val endDate: String,
    val leaveType: String,
    val reason: String,
)

data class HolidayDto(
    val _id: String = "",
    val name: String = "",
    val date: String = "",
    val type: String? = null,
)

// ---------- Doubt Sessions ----------
data class MentorDto(
    val _id: String = "",
    val fullName: String = "",
    val title: String? = null,
    val role: String? = null,
    val availableForDoubts: Boolean = true,
    val avgRating: Double = 0.0,
    val totalSessionsCompleted: Int = 0,
    val skills: List<NamedRef>? = emptyList(),
)

data class DoubtMentorsDataDto(
    val mentors: List<MentorDto> = emptyList(),
    val myAvailability: Boolean? = false,
)

data class DoubtSessionDto(
    val _id: String = "",
    val requesterId: NamedRef? = null,
    val mentorId: NamedRef? = null,
    val topic: String = "",
    val doubtDescription: String? = null,
    val scheduledDate: String = "",
    val timeSlot: String = "",
    val durationMinutes: Int = 30,
    val meetingMode: String = "online",
    val status: String = "requested",
    val meetingLink: String? = null,
    val rating: Int? = null,
    val npsScore: Int? = null,
)

data class BookDoubtSessionRequest(
    val mentorId: String,
    val topic: String,
    val doubtDescription: String,
    val scheduledDate: String,
    val timeSlot: String,
    val durationMinutes: Int = 30,
    val meetingMode: String = "online",
)

data class UpdateDoubtStatusRequest(
    val status: String,
    val meetingLink: String? = null,
    val mentorNotes: String? = null,
)

data class RateDoubtSessionRequest(
    val rating: Int,
    val feedback: String? = null,
)

data class ToggleDoubtAvailabilityRequest(val available: Boolean)

// ---------- AI Copilot & Notifications ----------
data class AiChatRequest(
    val message: String,
    val conversationId: String? = null,
)

data class AiToolCallDto(
    val name: String = "",
    val result: Map<String, Any?>? = null,
)

data class AiChatDataDto(
    val conversationId: String = "",
    val reply: String = "",
    val provider: String? = null,
    val toolCalls: List<AiToolCallDto>? = emptyList(),
)

data class ExecuteRebalanceRequest(
    val taskId: String,
    val newAssigneeId: String,
    val reason: String? = "AI Copilot Mobile Rebalance",
)

data class NotificationMetadataDto(
    val category: String? = null,
    val postedByName: String? = null,
    val postedByRole: String? = null,
)

data class NotificationDto(
    val _id: String = "",
    val title: String = "",
    val message: String = "",
    val type: String? = "system",
    val entityType: String? = null,
    val entityId: String? = null,
    val metadata: NotificationMetadataDto? = null,
    val isRead: Boolean = false,
    val createdAt: String? = null,
)

data class PostAnnouncementRequest(
    val title: String,
    val message: String,
    val category: String = "Company News",
)

data class ProjectDto(
    val _id: String = "",
    val title: String = "",
    val key: String = "",
    val departmentId: NamedRef? = null,
)

data class DepartmentDto(
    val _id: String = "",
    val name: String = "",
)

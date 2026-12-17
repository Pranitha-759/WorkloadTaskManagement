package com.worksphere.app.data.remote

import com.worksphere.app.data.model.*
import retrofit2.http.*

interface WorkSphereApi {
    // Auth
    @POST("auth/login-otp")
    suspend fun loginWithOtp(@Body body: LoginRequest): ApiResponse<OtpChallengeDto>

    @POST("auth/verify-otp")
    suspend fun verifyOtp(@Body body: VerifyOtpRequest): ApiResponse<AuthSessionDto>

    @POST("auth/resend-otp")
    suspend fun resendOtp(@Body body: ResendOtpRequest): ApiResponse<OtpChallengeDto>

    @POST("auth/visitor-otp")
    suspend fun requestVisitorOtp(@Body body: VisitorOtpRequest): ApiResponse<OtpChallengeDto>

    @POST("auth/visitor-verify")
    suspend fun verifyVisitorOtp(@Body body: VerifyOtpRequest): ApiResponse<AuthSessionDto>

    @GET("auth/me")
    suspend fun getMe(): ApiResponse<UserDto>

    @POST("auth/change-password")
    suspend fun changePassword(@Body body: ChangePasswordRequest): ApiResponse<Any>

    // Dashboard
    @GET("dashboard/stats")
    suspend fun getDashboardStats(): DashboardStatsResponse

    // Tasks & Stages
    @GET("tasks")
    suspend fun getTasks(
        @Query("search") search: String? = null,
        @Query("status") status: String? = null,
    ): ApiResponse<List<TaskDto>>

    @GET("tasks/{id}")
    suspend fun getTaskById(@Path("id") id: String): ApiResponse<TaskDto>

    @POST("tasks")
    suspend fun createTask(@Body body: CreateTaskRequest): ApiResponse<TaskDto>

    @PATCH("tasks/{id}/stages/{stageId}")
    suspend fun toggleStage(
        @Path("id") taskId: String,
        @Path("stageId") stageId: String,
        @Body body: ToggleStageRequest,
    ): ApiResponse<TaskDto>

    @POST("tasks/{id}/stages")
    suspend fun addStage(
        @Path("id") taskId: String,
        @Body body: AddStageRequest,
    ): ApiResponse<TaskDto>

    @POST("tasks/{id}/stages/{stageId}/comments")
    suspend fun addStageComment(
        @Path("id") taskId: String,
        @Path("stageId") stageId: String,
        @Body body: AddStageCommentRequest,
    ): ApiResponse<TaskDto>

    @POST("tasks/{id}/attachments")
    suspend fun addTaskAttachment(
        @Path("id") taskId: String,
        @Body body: TaskAttachmentDto,
    ): ApiResponse<TaskDto>

    @DELETE("tasks/{id}/attachments/{attachmentId}")
    suspend fun removeTaskAttachment(
        @Path("id") taskId: String,
        @Path("attachmentId") attachmentId: String,
    ): ApiResponse<TaskDto>

    // Smart Assign
    @POST("assignments/recommend")
    suspend fun recommendAssignees(@Body body: SmartAssignRequest): ApiResponse<List<SmartAssignCandidateDto>>

    @POST("assignments/confirm")
    suspend fun confirmAssignment(@Body body: ConfirmAssignmentRequest): ApiResponse<TaskDto>

    // Workload & Heatmap
    @GET("workload/heatmap")
    suspend fun getHeatmap(@Query("days") days: Int = 14): ApiResponse<HeatmapDataDto>

    @GET("workload/teams/summary")
    suspend fun getTeamsWorkload(): ApiResponse<List<TeamWorkloadDto>>

    @GET("alerts/summary")
    suspend fun getAlertsSummary(): ApiResponse<AlertsSummaryDto>

    // Timesheets, Leaves, Holidays
    @GET("timesheets")
    suspend fun getTimesheets(): ApiResponse<List<TimesheetDto>>

    @POST("timesheets")
    suspend fun logTime(@Body body: CreateTimesheetRequest): ApiResponse<TimesheetDto>

    @PATCH("timesheets/{id}/approve")
    suspend fun approveTimesheet(
        @Path("id") id: String,
        @Body body: ReviewDecisionRequest = ReviewDecisionRequest("Approved via Android"),
    ): ApiResponse<TimesheetDto>

    @PATCH("timesheets/{id}/reject")
    suspend fun rejectTimesheet(
        @Path("id") id: String,
        @Body body: ReviewDecisionRequest = ReviewDecisionRequest("Rejected via Android"),
    ): ApiResponse<TimesheetDto>

    @GET("leaves")
    suspend fun getLeaves(): ApiResponse<List<LeaveDto>>

    @POST("leaves")
    suspend fun requestLeave(@Body body: CreateLeaveRequest): ApiResponse<LeaveDto>

    @PATCH("leaves/{id}/approve")
    suspend fun approveLeave(
        @Path("id") id: String,
        @Body body: ReviewDecisionRequest = ReviewDecisionRequest("Approved via Android"),
    ): ApiResponse<LeaveDto>

    @PATCH("leaves/{id}/reject")
    suspend fun rejectLeave(
        @Path("id") id: String,
        @Body body: ReviewDecisionRequest = ReviewDecisionRequest("Rejected via Android"),
    ): ApiResponse<LeaveDto>

    @PATCH("leaves/{id}/cancel")
    suspend fun cancelLeave(@Path("id") id: String): ApiResponse<LeaveDto>

    @GET("holidays")
    suspend fun getHolidays(): ApiResponse<List<HolidayDto>>

    // Doubt Sessions
    @GET("doubt-sessions/mentors")
    suspend fun getDoubtMentors(): ApiResponse<DoubtMentorsDataDto>

    @GET("doubt-sessions")
    suspend fun getDoubtSessions(): ApiResponse<List<DoubtSessionDto>>

    @GET("doubt-sessions/leaderboard")
    suspend fun getDoubtLeaderboard(): ApiResponse<List<MentorDto>>

    @PATCH("doubt-sessions/availability")
    suspend fun toggleDoubtAvailability(@Body body: ToggleDoubtAvailabilityRequest): ApiResponse<Any>

    @POST("doubt-sessions")
    suspend fun bookDoubtSession(@Body body: BookDoubtSessionRequest): ApiResponse<DoubtSessionDto>

    @PATCH("doubt-sessions/{id}/status")
    suspend fun updateDoubtStatus(
        @Path("id") id: String,
        @Body body: UpdateDoubtStatusRequest,
    ): ApiResponse<DoubtSessionDto>

    @POST("doubt-sessions/{id}/rate")
    suspend fun rateDoubtSession(
        @Path("id") id: String,
        @Body body: RateDoubtSessionRequest,
    ): ApiResponse<Any>

    // AI Copilot & Notifications & Meta
    @POST("ai/chat")
    suspend fun aiChat(@Body body: AiChatRequest): ApiResponse<AiChatDataDto>

    @POST("ai/rebalance/execute")
    suspend fun executeRebalance(@Body body: ExecuteRebalanceRequest): ApiResponse<Any>

    @GET("notifications")
    suspend fun getNotifications(): ApiResponse<List<NotificationDto>>

    @GET("notifications/announcements")
    suspend fun getAnnouncements(@Query("limit") limit: Int = 10): ApiResponse<List<NotificationDto>>

    @POST("notifications/announcements")
    suspend fun postAnnouncement(@Body body: PostAnnouncementRequest): ApiResponse<Any>

    @PATCH("notifications/{id}/read")
    suspend fun markNotificationRead(@Path("id") id: String): ApiResponse<Any>

    @POST("notifications/read-all")
    suspend fun markAllNotificationsRead(): ApiResponse<Any>

    @GET("projects")
    suspend fun getProjects(): ApiResponse<List<ProjectDto>>

    @GET("departments")
    suspend fun getDepartments(): ApiResponse<List<DepartmentDto>>

    @GET("users")
    suspend fun getUsers(): ApiResponse<List<UserDto>>
}

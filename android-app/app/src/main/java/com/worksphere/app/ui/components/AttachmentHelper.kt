package com.worksphere.app.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import coil.compose.AsyncImage
import com.worksphere.app.data.model.TaskAttachmentDto
import com.worksphere.app.ui.theme.*
import java.io.File

private const val MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024L

val CLEARANCE_MIME_TYPES = arrayOf(
    "application/pdf",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
    "image/*"
)

fun detectAttachmentType(name: String, mime: String?): String {
    val n = name.lowercase()
    val m = (mime ?: "").lowercase()
    return when {
        m.contains("pdf") || n.endsWith(".pdf") -> "pdf"
        m.contains("spreadsheet") || m.contains("excel") || m.contains("csv") ||
            n.endsWith(".xlsx") || n.endsWith(".xls") || n.endsWith(".csv") -> "excel"
        m.startsWith("image/") || n.endsWith(".png") || n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".webp") -> "image"
        else -> "other"
    }
}

fun readPickedAttachment(context: Context, uri: Uri): Result<TaskAttachmentDto> = runCatching {
    val resolver = context.contentResolver
    var fileName = "clearance_${System.currentTimeMillis()}"
    var fileSize = 0L

    resolver.query(uri, null, null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
            val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
            if (nameIdx >= 0) fileName = cursor.getString(nameIdx) ?: fileName
            if (sizeIdx >= 0) fileSize = cursor.getLong(sizeIdx)
        }
    }

    val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
        ?: error("Unable to open selected file")

    if (fileSize <= 0L) fileSize = bytes.size.toLong()
    if (bytes.size > MAX_ATTACHMENT_BYTES) {
        error("File \"$fileName\" exceeds 5 MB limit")
    }

    val mime = resolver.getType(uri) ?: when {
        fileName.endsWith(".pdf", true) -> "application/pdf"
        fileName.endsWith(".xlsx", true) -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        fileName.endsWith(".xls", true) -> "application/vnd.ms-excel"
        fileName.endsWith(".csv", true) -> "text/csv"
        else -> "application/octet-stream"
    }

    val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
    val dataUrl = "data:$mime;base64,$b64"
    TaskAttachmentDto(
        name = fileName,
        url = dataUrl,
        mimeType = mime,
        fileType = detectAttachmentType(fileName, mime),
        size = fileSize
    )
}

fun openAttachmentInDevice(context: Context, attachment: TaskAttachmentDto) {
    try {
        val url = attachment.url
        if (url.startsWith("http://") || url.startsWith("https://")) {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
            context.startActivity(Intent.createChooser(intent, "Open ${attachment.name}"))
            return
        }
        val commaIdx = url.indexOf(',')
        if (commaIdx <= 0) {
            Toast.makeText(context, "Unsupported file format", Toast.LENGTH_SHORT).show()
            return
        }
        val header = url.substring(0, commaIdx)
        val mime = attachment.mimeType
            ?: header.substringAfter("data:", "").substringBefore(";").ifBlank { "*/*" }
        val rawB64 = url.substring(commaIdx + 1)
        val decoded = Base64.decode(rawB64, Base64.DEFAULT)

        val dir = File(context.cacheDir, "clearance").apply { mkdirs() }
        val safeName = attachment.name.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val outFile = File(dir, safeName)
        outFile.writeBytes(decoded)

        val contentUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Open ${attachment.name}"))
    } catch (e: Throwable) {
        Toast.makeText(context, "No app available to open ${attachment.name}", Toast.LENGTH_SHORT).show()
    }
}

@Composable
fun ClearanceAttachmentsCard(
    attachments: List<TaskAttachmentDto>,
    canManage: Boolean,
    onPickFile: () -> Unit,
    onOpenFile: (TaskAttachmentDto) -> Unit,
    onRemoveFile: ((Int, TaskAttachmentDto) -> Unit)? = null,
) {
    EnterpriseCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    "Task Clearance Files (${attachments.size})",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyPrimary
                )
                Text(
                    "PDF specs, Excel sheets & reference photos for complete task clarity.",
                    fontSize = 11.sp,
                    color = TextSecondary
                )
            }
            if (canManage) {
                OutlinedButton(
                    onClick = onPickFile,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Icon(Icons.Rounded.AttachFile, contentDescription = null, modifier = Modifier.size(14.dp), tint = BlueAccent)
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Attach", fontSize = 11.sp, color = BlueAccent)
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        if (attachments.isEmpty()) {
            Text(
                "No PDF, Excel, or photo attached to this task yet.",
                fontSize = 12.sp,
                color = TextSecondary
            )
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                attachments.forEachIndexed { idx, att ->
                    val fType = att.fileType ?: detectAttachmentType(att.name, att.mimeType)
                    val (fg, bg) = when (fType) {
                        "pdf" -> DangerRed to DangerBg
                        "excel" -> SuccessGreen to SuccessBg
                        "image" -> BlueAccent to InfoBg
                        else -> TextSecondary to Color(0xFFF1F5F9)
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xFFF8FAFC),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = when (fType) {
                                        "pdf" -> Icons.Rounded.PictureAsPdf
                                        "excel" -> Icons.Rounded.TableChart
                                        "image" -> Icons.Rounded.Image
                                        else -> Icons.Rounded.InsertDriveFile
                                    },
                                    contentDescription = null,
                                    tint = fg,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        att.name,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = NavyPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    val sizeLabel = if (att.size > 1024 * 1024) {
                                        String.format("%.1f MB", att.size / (1024.0 * 1024.0))
                                    } else if (att.size > 0) {
                                        "${att.size / 1024} KB"
                                    } else "File"
                                    Text("$sizeLabel", fontSize = 10.sp, color = TextSecondary)
                                }
                                StatusPill(fType, fg, bg)
                                Spacer(modifier = Modifier.width(6.dp))
                                TextButton(
                                    onClick = { onOpenFile(att) },
                                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text("Open", fontSize = 11.sp, color = BlueAccent, fontWeight = FontWeight.SemiBold)
                                }
                                if (canManage && onRemoveFile != null) {
                                    IconButton(
                                        onClick = { onRemoveFile(idx, att) },
                                        modifier = Modifier.size(26.dp)
                                    ) {
                                        Icon(Icons.Rounded.DeleteOutline, contentDescription = "Remove", tint = DangerRed, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                            if (fType == "image" && att.url.isNotBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                                AsyncImage(
                                    model = att.url,
                                    contentDescription = att.name,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(120.dp)
                                        .clip(RoundedCornerShape(6.dp))
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

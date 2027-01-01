using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Ai;
using MyProject.Application.Abstractions.Dicom;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/dicom")]
public sealed class DicomController(
    AppDbContext db,
    IDicomParser dicomParser,
    IAiAnalysisEngine aiAnalysisEngine,
    IWebHostEnvironment environment,
    INotificationDeliveryService notificationDeliveryService) : ControllerBase
{
    private const long MaxDicomFileSize = 100 * 1024 * 1024;

    /// <summary>DICOM dosyası yükler, DICOM başlık bilgilerini çıkarır ve kaydı oluşturur.</summary>
    [HttpPost("upload")]
    [RequestSizeLimit(MaxDicomFileSize)]
    public async Task<IActionResult> Upload([FromForm] DicomUploadRequest request, CancellationToken cancellationToken)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Unauthorized();

        var patientId = identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient
            ? identity.UserId
            : request.PatientId;

        if (patientId == Guid.Empty)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Hasta seçilmedi", Detail = "Doktor yüklemesi için PatientId zorunludur." });

        if (!await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, cancellationToken))
            return NotFound();

        if (request.File is null || request.File.Length == 0)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Dosya yok", Detail = "Yüklenecek DICOM dosyası seçilmelidir." });
        if (request.File.Length > MaxDicomFileSize)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Dosya çok büyük", Detail = "DICOM dosyası 100 MB'ı aşamaz." });

        var study = DicomStudy.Create(patientId, identity.UserId, request.File.FileName, string.Empty);
        var relativeDirectory = Path.Combine("App_Data", "dicom", patientId.ToString("D"));
        var storageDirectory = Path.Combine(environment.ContentRootPath, relativeDirectory);
        Directory.CreateDirectory(storageDirectory);

        var storedFileName = $"{study.Id:N}.dcm";
        var relativePath = Path.Combine(relativeDirectory, storedFileName);
        var absolutePath = Path.Combine(environment.ContentRootPath, relativePath);

        await using (var source = request.File.OpenReadStream())
        {
            await using var target = System.IO.File.Create(absolutePath);
            await source.CopyToAsync(target, cancellationToken);
        }

        await using (var fileStream = System.IO.File.OpenRead(absolutePath))
        {
            try
            {
                var metadata = await dicomParser.ParseAsync(fileStream, cancellationToken);
                study.SetStoredRelativePath(relativePath);
                study.SetDicomMetadata(metadata.StudyInstanceUid, metadata.SeriesInstanceUid,
                    metadata.SopInstanceUid, metadata.Modality, metadata.StudyDate,
                    metadata.SeriesDescription, metadata.StudyDescription, metadata.MetadataJson);
            }
            catch
            {
                study.MarkInvalid();
            }
        }

        if (!string.IsNullOrWhiteSpace(study.SopInstanceUid) &&
            await db.DicomStudies.IgnoreQueryFilters()
                .AnyAsync(item => item.SopInstanceUid == study.SopInstanceUid, cancellationToken))
        {
            System.IO.File.Delete(absolutePath);
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Yinelenen DICOM kaydı",
                Detail = "Bu DICOM dosyası daha önce yüklenmiş."
            });
        }

        db.DicomStudies.Add(study);
        await db.SaveChangesAsync(cancellationToken);

        if (study.Status != "Invalid")
        {
            var notification = Notification.Create(patientId, NotificationType.ImagingStudyAvailable,
                "Yeni görüntüleme kaydı", "Hesabınızda yeni bir görüntüleme kaydı var.",
                identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor ? identity.UserId : null);
            if (notification.IsFailure)
                throw new InvalidOperationException($"Could not create a DICOM notification: {notification.Error.Description}");
            notification.Value.SetTenant(study.TenantId!);
            db.Notifications.Add(notification.Value);
            await db.SaveChangesAsync(cancellationToken);
            await notificationDeliveryService.SendPatientNotificationAsync(notification.Value, cancellationToken);
        }

        return study.Status == "Invalid"
            ? BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Geçersiz DICOM dosyası",
                Detail = "Dosya okunabilir bir DICOM Part 10 dosyası değil."
            })
            : Ok(Map(study));
    }

    /// <summary>Yetkili kullanıcıya ait DICOM çalışmalarını listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetList(CancellationToken cancellationToken)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Unauthorized();

        var query = db.DicomStudies.AsNoTracking();
        if (!identity.IsAdmin)
        {
            query = identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient
                ? query.Where(item => item.PatientId == identity.UserId)
                : query.Where(item => db.TelemedicineConsultations.Any(consultation =>
                    consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId));
        }

        var items = await query.OrderByDescending(item => item.CreatedAt).ToListAsync(cancellationToken);
        return Ok(items.Select(Map));
    }

    /// <summary>DICOM çalışma metadata bilgilerini ve yetkili kullanıcının PDF/film dosyasına erişimini döndürür.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id, CancellationToken cancellationToken)
    {
        var access = await TryGetAccessibleStudyAsync(id, cancellationToken);
        if (!access.Success)
            return NotFound();

        return Ok(Map(access.Study!));
    }

    /// <summary>DICOM kaydına doktor notu ekler veya günceller; kaynak DICOM metadata ve dosyası değişmez.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateStudy(Guid id, UpdateDicomStudyRequest request, CancellationToken cancellationToken)
    {
        var study = await GetTrackedAccessibleStudyAsync(id, cancellationToken);
        if (study is null) return NotFound();

        var result = study.UpdateClinicalNotes(request.ClinicalNotes);
        if (result.IsFailure) return BadRequest(result.Error);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(Map(study));
    }

    /// <summary>DICOM çalışma kaydını geri alınabilir biçimde siler; radyoloji siparişiyle ilişkili kayıtlar korunur.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteStudy(Guid id, CancellationToken cancellationToken)
    {
        var study = await GetTrackedAccessibleStudyAsync(id, cancellationToken);
        if (study is null) return NotFound();
        if (await db.RadiologyOrders.AnyAsync(item => item.DicomStudyId == id, cancellationToken))
            return Conflict("A DICOM study linked to a radiology order cannot be deleted.");

        study.SoftDelete();
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    /// <summary>DICOM dosyasını yetkili kullanıcıya indirilmek üzere döndürür.</summary>
    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, CancellationToken cancellationToken)
    {
        var access = await TryGetAccessibleStudyAsync(id, cancellationToken);
        if (!access.Success)
            return NotFound();

        var study = access.Study!;
        var absolutePath = Path.Combine(environment.ContentRootPath, study.StoredRelativePath);
        if (!System.IO.File.Exists(absolutePath))
            return NotFound();

        return PhysicalFile(absolutePath, "application/dicom", study.OriginalFileName);
    }

    /// <summary>DICOM header/metadata bilgilerini güvenli, tanı koymayan sınırlarda yapay zekâya gönderir.</summary>
    [HttpPost("{id:guid}/analyze")]
    public async Task<IActionResult> Analyze(Guid id, CancellationToken cancellationToken)
    {
        var access = await TryGetAccessibleStudyAsync(id, cancellationToken);
        if (!access.Success)
            return NotFound();

        var study = access.Study!;
        if (study!.Status == "Invalid")
            return BadRequest(new ProblemDetails { Status = 400, Title = "Geçersiz DICOM", Detail = "Geçersiz DICOM dosyası yorumlanamaz." });

        var existing = await db.AiAnalyses.AsNoTracking()
            .Where(item => item.PatientId == study.PatientId)
            .Where(item => item.AnalysisResult.Contains(study.Id.ToString()))
            .OrderByDescending(item => item.AnalyzedAt)
            .FirstOrDefaultAsync(cancellationToken);
        if (existing is not null)
            return Ok(existing);

        var context = "DICOM çalışma metadata bilgileri (piksel verisi veya görüntü analizi yapılmadı):\n" +
            (study.MetadataJson ?? "Metadata bulunamadı") +
            $"\nÇalışma kaydı: {study.Id}";

        var result = await aiAnalysisEngine.AnalyzeAsync(AnalysisType.DicomMetadataReview,
            [], context, cancellationToken);
        if (result.IsFailure)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
            {
                Status = 503,
                Title = "AI yorumu oluşturulamadı",
                Detail = result.Error.Description
            });

        var analysis = MyProject.Domain.Entities.AiAnalysis.Create(study.PatientId,
            AnalysisType.DicomMetadataReview, result.Value.Summary, result.Value.RiskScore).Value;
        db.AiAnalyses.Add(analysis);
        await db.SaveChangesAsync(cancellationToken);
        study.MarkAiAnalyzed(analysis.Id);
        await db.SaveChangesAsync(cancellationToken);

        return Ok(analysis);
    }

    private async Task<DicomStudy?> GetTrackedAccessibleStudyAsync(Guid id, CancellationToken cancellationToken)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return null;

        var study = await db.DicomStudies.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (study is null)
            return null;

        var canAccess = identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient
            ? study.PatientId == identity.UserId
            : await ConsultationAccess.CanAccessPatientAsync(db, study.PatientId, identity, cancellationToken);
        return canAccess ? study : null;
    }

    private async Task<(bool Success, DicomStudy? Study, ConsultationIdentity? Identity)> TryGetAccessibleStudyAsync(
        Guid id,
        CancellationToken cancellationToken)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return (false, null, null);

        var study = await db.DicomStudies.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (study is null)
            return (false, null, identity);

        var canAccess = identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient
            ? study.PatientId == identity.UserId
            : await ConsultationAccess.CanAccessPatientAsync(db, study.PatientId, identity, cancellationToken);

        return canAccess ? (true, study, identity) : (false, null, identity);
    }

    private static DicomStudyResponse Map(DicomStudy study)
        => new(study.Id, study.PatientId, study.OriginalFileName, study.StudyInstanceUid,
            study.SeriesInstanceUid, study.SopInstanceUid, study.Modality, study.StudyDate,
            study.SeriesDescription, study.StudyDescription, study.ClinicalNotes, study.Status, study.AiAnalysisId, study.CreatedAt);

    public sealed record DicomUploadRequest(Guid PatientId, IFormFile? File);
    public sealed record UpdateDicomStudyRequest(string? ClinicalNotes);

    public sealed record DicomStudyResponse(
        Guid Id,
        Guid PatientId,
        string OriginalFileName,
        string? StudyInstanceUid,
        string? SeriesInstanceUid,
        string? SopInstanceUid,
        string? Modality,
        string? StudyDate,
        string? SeriesDescription,
        string? StudyDescription,
        string? ClinicalNotes,
        string Status,
        Guid? AiAnalysisId,
        DateTime CreatedAt);
}

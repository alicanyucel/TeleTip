using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Abstractions;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare")]
public sealed class TeleCareMutationsController(AppDbContext db, IConfiguration configuration) : ControllerBase
{
    /// <summary>Hastanın yalnızca kendi profil bilgilerini güncellemesini sağlar.</summary>
    [HttpPut("patients/{id:guid}")]
    public async Task<IActionResult> UpdatePatient(Guid id, UpdatePatientRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await UpdateEntity<Patient>(id,
            patient => patient.UpdateProfile(request.FirstName, request.LastName, request.DateOfBirth, request.PhoneNumber, request.Email),
            patient => Task.FromResult(identity.Role == ApiParticipantRole.Patient && identity.UserId == patient.Id), ct);
    }

    /// <summary>Hastanın kendi profilini silmeden, geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("patients/{id:guid}")]
    public async Task<IActionResult> DeletePatient(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await SoftDeleteEntity<Patient>(id,
            patient => Task.FromResult(identity.Role == ApiParticipantRole.Patient && identity.UserId == patient.Id), ct);
    }

    /// <summary>Doktorun yalnızca kendi mesleki ve iletişim bilgilerini güncellemesini sağlar.</summary>
    [HttpPut("doctors/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateDoctor(Guid id, UpdateDoctorRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<Doctor>(id,
            doctor => doctor.UpdateProfile(request.FirstName, request.LastName, request.Specialization, request.LicenseNumber, request.PhoneNumber, request.Email),
            doctor => Task.FromResult(identity.UserId == doctor.Id), ct);
    }

    /// <summary>Doktorun kendi hesabını geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("doctors/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteDoctor(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await SoftDeleteEntity<Doctor>(id, doctor => Task.FromResult(identity.UserId == doctor.Id), ct);
    }

    /// <summary>Pasife alınmış hasta profilini yeniden aktifleştirir.</summary>
    [HttpPost("patients/{id:guid}/reactivate")]
    public async Task<IActionResult> ReactivatePatient(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var patient = await db.Patients.IgnoreQueryFilters()
            .FirstOrDefaultAsync(item => item.Id == id, ct);
        if (patient is null)
            return NotFound();
        if (!identity.IsAdmin && (identity.Role != ApiParticipantRole.Patient || identity.UserId != patient.Id))
            return Forbid();

        patient.Restore();
        await db.SaveChangesAsync(ct);
        return Ok(patient);
    }

    /// <summary>Pasife alınmış doktor profilini yeniden aktifleştirir.</summary>
    [HttpPost("doctors/{id:guid}/reactivate")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> ReactivateDoctor(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var doctor = await db.Doctors.IgnoreQueryFilters()
            .FirstOrDefaultAsync(item => item.Id == id, ct);
        if (doctor is null)
            return NotFound();
        if (!identity.IsAdmin && identity.UserId != doctor.Id)
            return Forbid();

        doctor.Restore();
        await db.SaveChangesAsync(ct);
        return Ok(doctor);
    }

    /// <summary>Görüşmeyi yeniden planlar ve eski saate ait hatırlatmaları pasife alır.</summary>
    [HttpPut("consultations/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateConsultation(Guid id, UpdateConsultationRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var consultation = await db.TelemedicineConsultations
            .FirstOrDefaultAsync(item => item.Id == id && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();

        var result = consultation.Reschedule(request.ScheduledAt);
        if (result.IsFailure)
            return BadRequest(result.Error);

        var oldReminders = await db.Notifications
            .Where(item => item.ConsultationId == id && item.Type == NotificationType.ConsultationReminder)
            .ToListAsync(ct);
        foreach (var reminder in oldReminders)
            reminder.SoftDelete();

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Görüşmeyi iptal eder ve görüşmeye ait hatırlatmaları pasife alır.</summary>
    [HttpDelete("consultations/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteConsultation(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var consultation = await db.TelemedicineConsultations
            .FirstOrDefaultAsync(item => item.Id == id && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();

        consultation.SoftDelete();
        var reminders = await db.Notifications
            .Where(item => item.ConsultationId == id && item.Type == NotificationType.ConsultationReminder)
            .ToListAsync(ct);
        foreach (var reminder in reminders)
            reminder.SoftDelete();

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Yetkili doktor veya hastanın bağlı sağlık cihazı bilgilerini güncellemesini sağlar.</summary>
    [HttpPut("devices/{id:guid}")]
    public async Task<IActionResult> UpdateDevice(Guid id, UpdateDeviceRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await UpdateEntity<IoTDevice>(id,
            device => device.UpdateDetails(request.Name, request.SerialNumber, request.Type),
            device => ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct), ct);
    }

    /// <summary>Yetkili doktor veya hastanın sağlık cihazı kaydını geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("devices/{id:guid}")]
    public async Task<IActionResult> DeleteDevice(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await SoftDeleteEntity<IoTDevice>(id,
            device => ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun erişim yetkisi bulunan hasta ölçümünü düzeltmesini sağlar.</summary>
    [HttpPut("measurements/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateMeasurement(Guid id, UpdateMeasurementRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<HealthMeasurement>(id,
            measurement => measurement.UpdateMeasurement(request.Type, request.Value, request.Unit, request.MeasuredAt, request.DeviceId),
            measurement => ConsultationAccess.CanAccessPatientAsync(db, measurement.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun erişim yetkisi bulunan sağlık ölçümünü geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("measurements/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteMeasurement(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await SoftDeleteEntity<HealthMeasurement>(id,
            measurement => ConsultationAccess.CanAccessPatientAsync(db, measurement.PatientId, identity, ct), ct);
    }

    /// <summary>Reçeteyi yazan doktorun reçete ayrıntılarını güncellemesini sağlar.</summary>
    [HttpPut("prescriptions/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdatePrescription(Guid id, UpdatePrescriptionRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<Prescription>(id,
            prescription => prescription.UpdateDetails(request.MedicationName, request.Dosage, request.Instructions, request.ExpiresAt),
            async prescription => prescription.DoctorId == identity.UserId &&
                await ConsultationAccess.CanAccessPatientAsync(db, prescription.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun kendi reçete kaydını geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("prescriptions/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeletePrescription(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await SoftDeleteEntity<Prescription>(id,
            async prescription => prescription.DoctorId == identity.UserId &&
                await ConsultationAccess.CanAccessPatientAsync(db, prescription.PatientId, identity, ct), ct);
    }

    /// <summary>Raporu oluşturan doktorun rapor başlığını ve içeriğini güncellemesini sağlar.</summary>
    [HttpPut("reports/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateReport(Guid id, UpdateReportRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<MedicalReport>(id,
            report => report.UpdateDetails(request.Title, request.Content),
            async report => report.DoctorId == identity.UserId &&
                await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct), ct);
    }

    /// <summary>Yetkili doktorun e-reçete kaydını sunucu bütünlük imzasıyla imzalamasını sağlar.</summary>
    [HttpPost("prescriptions/{id:guid}/sign")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> SignPrescription(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var prescription = await db.Prescriptions.FirstOrDefaultAsync(item => item.Id == id && item.DoctorId == identity.UserId, ct);
        if (prescription is null || !await ConsultationAccess.CanAccessPatientAsync(db, prescription.PatientId, identity, ct))
            return NotFound();

        var signature = CreateDocumentSignature("prescription", prescription.Id, prescription.PatientId,
            prescription.DoctorId, prescription.IssuedAt, prescription.MedicationName, prescription.Dosage,
            prescription.Instructions, prescription.ExpiresAt?.ToString("O", System.Globalization.CultureInfo.InvariantCulture));
        prescription.Sign(identity.UserId, signature);
        await db.SaveChangesAsync(ct);

        return Ok(CreateSignatureResponse(prescription.Id, "Prescription", prescription.SignedByDoctorId,
            prescription.SignedAtUtc, prescription.SignatureHash));
    }

    /// <summary>E-reçete imzasının kayıt içeriğine karşı bütünlüğünü doğrular.</summary>
    [HttpGet("prescriptions/{id:guid}/signature")]
    public async Task<IActionResult> VerifyPrescriptionSignature(Guid id, CancellationToken ct)
    {
        var prescription = await db.Prescriptions.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (prescription is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, prescription.PatientId, identity, ct))
            return NotFound();

        var expected = prescription.SignatureHash is null ? null : CreateDocumentSignature("prescription", prescription.Id,
            prescription.PatientId, prescription.DoctorId, prescription.IssuedAt, prescription.MedicationName,
            prescription.Dosage, prescription.Instructions,
            prescription.ExpiresAt?.ToString("O", System.Globalization.CultureInfo.InvariantCulture));
        var valid = prescription.SignatureHash is not null && expected is not null &&
            FixedEquals(prescription.SignatureHash, expected);

        return Ok(new DocumentSignatureVerification(valid, valid ? "Imza gecerli ve kayit icerigiyle eslesiyor." : "Imza bulunmuyor veya kayit icerigi imzalamadan sonra degistirilmis.",
            prescription.SignedByDoctorId, prescription.SignedAtUtc));
    }

    /// <summary>Yetkili doktorun tıbbi rapor kaydını sunucu bütünlük imzasıyla imzalamasını sağlar.</summary>
    [HttpPost("reports/{id:guid}/sign")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> SignReport(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var report = await db.MedicalReports.FirstOrDefaultAsync(item => item.Id == id && item.DoctorId == identity.UserId, ct);
        if (report is null || !await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct))
            return NotFound();

        var signature = CreateDocumentSignature("report", report.Id, report.PatientId, report.DoctorId,
            report.IssuedAt, report.Title, report.Content);
        report.Sign(identity.UserId, signature);
        await db.SaveChangesAsync(ct);

        return Ok(CreateSignatureResponse(report.Id, "MedicalReport", report.SignedByDoctorId,
            report.SignedAtUtc, report.SignatureHash));
    }

    /// <summary>Tıbbi rapor imzasının kayıt içeriğine karşı bütünlüğünü doğrular.</summary>
    [HttpGet("reports/{id:guid}/signature")]
    public async Task<IActionResult> VerifyReportSignature(Guid id, CancellationToken ct)
    {
        var report = await db.MedicalReports.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (report is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct))
            return NotFound();

        var expected = report.SignatureHash is null ? null : CreateDocumentSignature("report", report.Id,
            report.PatientId, report.DoctorId, report.IssuedAt, report.Title, report.Content);
        var valid = report.SignatureHash is not null && expected is not null &&
            FixedEquals(report.SignatureHash, expected);

        return Ok(new DocumentSignatureVerification(valid, valid ? "Imza gecerli ve kayit icerigiyle eslesiyor." : "Imza bulunmuyor veya kayit icerigi imzalamadan sonra degistirilmis.",
            report.SignedByDoctorId, report.SignedAtUtc));
    }

    /// <summary>Doktorun kendi tıbbi raporunu geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("reports/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteReport(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await SoftDeleteEntity<MedicalReport>(id,
            async report => report.DoctorId == identity.UserId &&
                await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun erişim yetkisi bulunan yapay zekâ analizinin türünü ve sonucunu güncellemesini sağlar.</summary>
    [HttpPut("analyses/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateAnalysis(Guid id, UpdateAnalysisRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<AiAnalysis>(id,
            analysis => analysis.UpdateAnalysis(request.Type, request.AnalysisResult, request.RiskScore),
            analysis => ConsultationAccess.CanAccessPatientAsync(db, analysis.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun erişim yetkisi bulunan analiz kaydını geri alınabilir biçimde pasife alır.</summary>
    [HttpDelete("analyses/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteAnalysis(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await SoftDeleteEntity<AiAnalysis>(id,
            analysis => ConsultationAccess.CanAccessPatientAsync(db, analysis.PatientId, identity, ct), ct);
    }

    /// <summary>Doktorun kendi bildirim başlığını, türünü ve mesajını güncellemesini sağlar.</summary>
    [HttpPut("notifications/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateNotification(Guid id, UpdateNotificationRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        return await UpdateEntity<Notification>(id,
            notification => notification.UpdateDetails(request.Type, request.Title, request.Message),
            async notification => notification.DoctorId == identity.UserId &&
                await ConsultationAccess.CanAccessPatientAsync(db, notification.PatientId, identity, ct), ct);
    }

    /// <summary>Hastanın kendi veya doktorun erişim yetkisi bulunan bildirimi pasife almasını sağlar.</summary>
    [HttpDelete("notifications/{id:guid}")]
    public async Task<IActionResult> DeleteNotification(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await SoftDeleteEntity<Notification>(id,
            async notification => identity.Role == ApiParticipantRole.Patient
                ? notification.PatientId == identity.UserId
                : notification.DoctorId == identity.UserId &&
                    await ConsultationAccess.CanAccessPatientAsync(db, notification.PatientId, identity, ct), ct);
    }

    /// <summary>Görüşme katılımcısının yalnızca kendi sohbet mesajını düzenlemesini sağlar.</summary>
    [HttpPut("chat-messages/{id:guid}")]
    public async Task<IActionResult> UpdateChatMessage(Guid id, UpdateChatMessageRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await UpdateEntity<ChatMessage>(id,
            message => message.EditMessage(request.Message),
            async message => IsMessageAuthor(message, identity) &&
                await ConsultationAccess.IsParticipantAsync(db, message.ConsultationId, identity, ct), ct);
    }

    /// <summary>Görüşme katılımcısının kendi mesajını geri alınabilir biçimde silmesini sağlar.</summary>
    [HttpDelete("chat-messages/{id:guid}")]
    public async Task<IActionResult> DeleteChatMessage(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        return await SoftDeleteEntity<ChatMessage>(id,
            async message => IsMessageAuthor(message, identity) &&
                await ConsultationAccess.IsParticipantAsync(db, message.ConsultationId, identity, ct), ct);
    }

    private async Task<IActionResult> UpdateEntity<TEntity>(
        Guid id,
        Func<TEntity, Result> update,
        Func<TEntity, Task<bool>> canAccess,
        CancellationToken ct)
        where TEntity : Entity
    {
        var entity = await db.Set<TEntity>().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (entity is null || !await canAccess(entity))
            return NotFound();

        var result = update(entity);
        if (result.IsFailure)
            return BadRequest(result.Error);

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<IActionResult> SoftDeleteEntity<TEntity>(
        Guid id,
        Func<TEntity, Task<bool>> canAccess,
        CancellationToken ct)
        where TEntity : Entity
    {
        var entity = await db.Set<TEntity>().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (entity is null || !await canAccess(entity))
            return NotFound();

        entity.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static bool IsMessageAuthor(ChatMessage message, ConsultationIdentity identity)
        => string.Equals(message.SenderId, identity.UserId.ToString(), StringComparison.OrdinalIgnoreCase) &&
           message.SenderRole == (identity.Role == ApiParticipantRole.Doctor
               ? ConsultationParticipantRole.Doctor
               : ConsultationParticipantRole.Patient);

    private string CreateDocumentSignature(string documentType, Guid documentId, Guid patientId, Guid doctorId,
        DateTime issuedAt, params string?[] fields)
    {
        var canonical = string.Join("\n", new[]
        {
            documentType,
            documentId.ToString("D"),
            patientId.ToString("D"),
            doctorId.ToString("D"),
            issuedAt.ToUniversalTime().ToString("O", System.Globalization.CultureInfo.InvariantCulture)
        }.Concat(fields.Select(field => field ?? string.Empty)));

        var signingSecret = configuration["Jwt:SecretKey"] ?? throw new InvalidOperationException("Document signing secret is not configured.");
        var purposeSeparatedKey = SHA256.HashData(Encoding.UTF8.GetBytes($"TeleTip.DocumentSignature\0{signingSecret}"));
        var hash = HMACSHA256.HashData(purposeSeparatedKey, Encoding.UTF8.GetBytes(canonical));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    private static DocumentSignatureResponse CreateSignatureResponse(Guid documentId, string documentType,
        Guid? signedByDoctorId, DateTime? signedAtUtc, string? signatureHash)
        => new(documentId, documentType, signedByDoctorId, signedAtUtc, signatureHash,
            "Bütünlük imzasıdır; gerçek ulusal e-reçete/e-imza/elektronik belge kapsamını taşımaz.");

    private static bool FixedEquals(string first, string second)
    {
        try
        {
            var firstBytes = Convert.FromHexString(first);
            var secondBytes = Convert.FromHexString(second);
            return firstBytes.Length == secondBytes.Length &&
                CryptographicOperations.FixedTimeEquals(firstBytes, secondBytes);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public sealed record DocumentSignatureResponse(Guid DocumentId, string DocumentType, Guid? SignedByDoctorId,
        DateTime? SignedAtUtc, string? SignatureHash, string ScopeWarning);
    public sealed record DocumentSignatureVerification(bool IsValid, string Message,
        Guid? SignedByDoctorId, DateTime? SignedAtUtc);

    public sealed record UpdatePatientRequest(string FirstName, string LastName, DateOnly DateOfBirth, string? PhoneNumber, string? Email);
    public sealed record UpdateDoctorRequest(string FirstName, string LastName, string Specialization, string LicenseNumber, string? PhoneNumber, string? Email);
    public sealed record UpdateConsultationRequest(DateTime ScheduledAt);
    public sealed record UpdateDeviceRequest(string Name, string SerialNumber, DeviceType Type);
    public sealed record UpdateMeasurementRequest(MeasurementType Type, decimal Value, string Unit, DateTime MeasuredAt, Guid? DeviceId);
    public sealed record UpdatePrescriptionRequest(string MedicationName, string Dosage, string Instructions, DateTime? ExpiresAt);
    public sealed record UpdateReportRequest(string Title, string Content);
    public sealed record UpdateAnalysisRequest(AnalysisType Type, string AnalysisResult, decimal? RiskScore);
    public sealed record UpdateNotificationRequest(NotificationType Type, string Title, string Message);
    public sealed record UpdateChatMessageRequest(string Message);
}

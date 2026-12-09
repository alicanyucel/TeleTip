using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Doktor onaylı, hastaya yönelik sadeleştirilmiş tıbbi rapor açıklamalarını yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/reports/{reportId:guid}/plain-language-explanation")]
public sealed class PatientReportExplanationsController(ISender sender, AppDbContext db) : ControllerBase
{
    /// <summary>Raporun yazarı olan doktor için yeni, onaysız bir sade dil taslağı üretir.</summary>
    [HttpPost]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> Generate(Guid reportId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var report = await db.MedicalReports
            .FirstOrDefaultAsync(item => item.Id == reportId && item.DoctorId == identity.UserId, ct);
        if (report is null || !await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct))
            return NotFound();

        var sourceHash = ComputeSourceHash(report.Title, report.Content);
        var sourceContext = JsonSerializer.Serialize(new
        {
            source = "doctor-authored-medical-report",
            report.Title,
            report.IssuedAt,
            reportContent = report.Content
        }, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var analysisResult = await sender.Send(new GenerateAiAnalysisCommand(
            report.PatientId, report.ConsultationId, AnalysisType.DoctorNoteTranslation, sourceContext), ct);
        if (analysisResult.IsFailure)
            return analysisResult.Error.Code switch
            {
                "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, analysisResult.Error),
                "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, analysisResult.Error),
                _ => BadRequest(analysisResult.Error)
            };

        var analysis = await db.AiAnalyses.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == analysisResult.Value && item.PatientId == report.PatientId &&
                item.Type == AnalysisType.DoctorNoteTranslation, ct);
        if (analysis is null)
            return StatusCode(StatusCodes.Status502BadGateway, new ProblemDetails
            {
                Status = StatusCodes.Status502BadGateway,
                Title = "Sadeleştirme taslağı kaydedilemedi."
            });

        var explanation = await db.PatientReportPlainLanguageVersions
            .SingleOrDefaultAsync(item => item.MedicalReportId == report.Id, ct);
        if (explanation is null)
        {
            var creation = PatientReportPlainLanguageVersion.Create(report.Id, analysis.Id, report.PatientId,
                identity.UserId, sourceHash, analysis.AnalysisResult, DateTime.UtcNow);
            if (creation.IsFailure)
                return BadRequest(creation.Error);
            explanation = creation.Value;
            db.PatientReportPlainLanguageVersions.Add(explanation);
        }
        else
        {
            var regeneration = explanation.Regenerate(analysis.Id, sourceHash, analysis.AnalysisResult, DateTime.UtcNow);
            if (regeneration.IsFailure)
                return BadRequest(regeneration.Error);
        }

        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(explanation, report.Title, report.IssuedAt));
    }

    /// <summary>Yalnızca rapor yazarı olan doktor, güncel taslağı hastaya görünür hale getirir.</summary>
    [HttpPost("approve")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> Approve(Guid reportId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var report = await db.MedicalReports.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == reportId && item.DoctorId == identity.UserId, ct);
        if (report is null || !await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct))
            return NotFound();

        var explanation = await db.PatientReportPlainLanguageVersions
            .SingleOrDefaultAsync(item => item.MedicalReportId == report.Id, ct);
        if (explanation is null)
            return NotFound();

        var result = explanation.Approve(identity.UserId,
            ComputeSourceHash(report.Title, report.Content), DateTime.UtcNow);
        if (result.IsFailure)
            return Conflict(result.Error);

        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(explanation, report.Title, report.IssuedAt));
    }

    /// <summary>Hastaya güncel, doktor onaylı sade rapor açıklamasını sunar.</summary>
    [HttpGet]
    public async Task<IActionResult> GetForPatient(Guid reportId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();

        var report = await db.MedicalReports.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == reportId, ct);
        if (report is null || !await ConsultationAccess.CanAccessPatientAsync(db, report.PatientId, identity, ct))
            return NotFound();

        if (identity.Role == ApiParticipantRole.Doctor && report.DoctorId != identity.UserId)
            return NotFound();

        var explanation = await db.PatientReportPlainLanguageVersions.AsNoTracking()
            .FirstOrDefaultAsync(item => item.MedicalReportId == report.Id && item.PatientId == report.PatientId, ct);
        if (explanation is null)
            return NotFound();

        if (explanation.Status != PatientReportExplanationStatus.Approved)
            return identity.Role == ApiParticipantRole.Patient
                ? NotFound()
                : Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Sadeleştirme henüz doktor tarafından onaylanmadı."
                });

        if (!string.Equals(explanation.SourceContentHash,
                ComputeSourceHash(report.Title, report.Content), StringComparison.Ordinal))
            return identity.Role == ApiParticipantRole.Patient
                ? NotFound()
                : Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Kaynak rapor değişmiş. Hastaya gösterilmeden önce yeni bir taslak oluşturulup onaylanmalıdır."
                });

        return Ok(ToResponse(explanation, report.Title, report.IssuedAt));
    }

    private bool TryGetIdentity(out ConsultationIdentity identity) =>
        ConsultationAccess.TryGetIdentity(User, out identity);

    private static string ComputeSourceHash(string reportTitle, string reportContent) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{reportTitle}\0{reportContent}")));

    private static PatientReportPlainLanguageExplanationResponse ToResponse(
        PatientReportPlainLanguageVersion explanation, string reportTitle, DateTime reportIssuedAtUtc) =>
        new(explanation.MedicalReportId, explanation.AiAnalysisId, reportTitle, reportIssuedAtUtc,
            explanation.PlainLanguageText, explanation.Status, explanation.GeneratedAtUtc,
            explanation.ApprovedAtUtc, explanation.ApprovedByDoctorId,
            "Bu metin doktorun yazdığı raporun AI destekli sadeleştirme taslağıdır. Tıbbi raporun yerine geçmez; tanı veya yeni tedavi önerisi değildir. Anlaşılmayan noktaları doktorunuza sorun.");
}

public sealed record PatientReportPlainLanguageExplanationResponse(Guid MedicalReportId, Guid AiAnalysisId,
    string ReportTitle, DateTime ReportIssuedAtUtc, string PlainLanguageText,
    PatientReportExplanationStatus Status, DateTime GeneratedAtUtc, DateTime? ApprovedAtUtc,
    Guid? ApprovedByDoctorId, string Disclaimer);

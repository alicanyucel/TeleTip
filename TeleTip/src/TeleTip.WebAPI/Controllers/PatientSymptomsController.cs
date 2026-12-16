using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın bildirdiği belirtileri kaydeder ve yetkili klinisyenlere zaman içindeki örüntüyü sunar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/symptoms")]
public sealed class PatientSymptomsController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);
    private const int MaximumPageSize = 100;

    /// <summary>Hastanın belirtilerini tarih aralığı ve sayfalama ile listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetSymptoms(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var rangeError))
            return BadRequest(rangeError);
        if (page < 1 || pageSize is < 1 or > MaximumPageSize)
            return BadRequest(new ProblemDetails { Title = "Geçersiz sayfalama bilgisi.", Detail = "page en az 1, pageSize 1 ile 100 arasında olmalıdır." });
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();

        var query = GetPatientQuery(patientId, fromUtc, toUtc);
        var totalCount = await query.CountAsync(ct);
        var offset = (long)(page - 1) * pageSize;
        var entries = new List<PatientSymptomResponse>();
        if (offset < totalCount)
        {
            var fetched = await query.OrderByDescending(entry => entry.ReportedAtUtc).ThenByDescending(entry => entry.Id)
                .Take((int)Math.Min(offset + pageSize, totalCount))
                .Select(entry => new PatientSymptomResponse(entry.Id, entry.PatientId, entry.Symptom,
                    entry.Severity, entry.Notes, entry.ReportedAtUtc, entry.CreatedAt))
                .ToListAsync(ct);
            entries = fetched.Skip((int)offset).ToList();
        }
        return Ok(new PatientSymptomsPage(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime,
            page, pageSize, totalCount, entries));
    }

    /// <summary>Hastanın kendisinin belirti kaydı oluşturmasını sağlar.</summary>
    [HttpPost]
    public async Task<IActionResult> CreateSymptom(Guid patientId, CreatePatientSymptomRequest request, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        if (!await db.Patients.AnyAsync(patient => patient.Id == patientId, ct))
            return NotFound();

        var result = PatientSymptomEntry.Create(patientId, request.Symptom, request.Severity,
            request.Notes, request.ReportedAtUtc.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);

        var entry = result.Value;
        db.PatientSymptomEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetSymptom), new { patientId, entryId = entry.Id }, ToResponse(entry));
    }

    /// <summary>Belirti kayıtlarının adet, ortalama şiddet ve en sık görülen belirtiler özetini döndürür.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var rangeError))
            return BadRequest(rangeError);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();

        var query = GetPatientQuery(patientId, fromUtc, toUtc);
        var count = await query.CountAsync(ct);
        var averageSeverity = count == 0 ? (double?)null : await query.AverageAsync(entry => (double)entry.Severity, ct);
        var frequencies = await query.GroupBy(entry => entry.Symptom)
            .Select(group => new { Symptom = group.Key, Count = group.Count() })
            .OrderByDescending(item => item.Count).ThenBy(item => item.Symptom).Take(10).ToListAsync(ct);
        var mostFrequent = frequencies.Select(item => new PatientSymptomFrequency(item.Symptom, item.Count)).ToList();
        return Ok(new PatientSymptomSummary(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime,
            count, averageSeverity, mostFrequent,
            "Bu özet hastanın bildirdiği kayıtları gösterir; tanı veya klinik risk değerlendirmesi değildir."));
    }

    /// <summary>Belirtilerin günlük kayıt adedi ve şiddet ortalaması eğilimini döndürür.</summary>
    [HttpGet("trends")]
    public async Task<IActionResult> GetTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var rangeError))
            return BadRequest(rangeError);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();

        var trends = await GetPatientQuery(patientId, fromUtc, toUtc)
            .GroupBy(entry => entry.ReportedAtUtc.Date)
            .Select(group => new PatientSymptomDailyTrend(group.Key, group.Count(), group.Average(entry => entry.Severity), group.Max(entry => entry.Severity)))
            .OrderBy(item => item.DateUtc).ToListAsync(ct);
        return Ok(new PatientSymptomTrends(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, trends,
            "Günlük özet yalnızca kaydedilmiş belirti bildirimlerini kapsar."));
    }

    /// <summary>Tek bir belirti kaydını, hasta erişim yetkisi doğrulandıktan sonra döndürür.</summary>
    [HttpGet("{entryId:guid}")]
    public async Task<IActionResult> GetSymptom(Guid patientId, Guid entryId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var entry = await db.PatientSymptomEntries.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        return entry is null ? NotFound() : Ok(ToResponse(entry));
    }

    /// <summary>Hastanın kendi belirti kaydını düzeltmesini sağlar.</summary>
    [HttpPut("{entryId:guid}")]
    public async Task<IActionResult> UpdateSymptom(Guid patientId, Guid entryId, UpdatePatientSymptomRequest request, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var entry = await db.PatientSymptomEntries.FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null)
            return NotFound();

        var result = entry.Update(request.Symptom, request.Severity, request.Notes, request.ReportedAtUtc.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(entry));
    }

    /// <summary>Hastanın kendi belirti kaydını geri alınabilir biçimde siler.</summary>
    [HttpDelete("{entryId:guid}")]
    public async Task<IActionResult> DeleteSymptom(Guid patientId, Guid entryId, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var entry = await db.PatientSymptomEntries.FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null)
            return NotFound();
        entry.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private IQueryable<PatientSymptomEntry> GetPatientQuery(Guid patientId, DateTimeOffset fromUtc, DateTimeOffset toUtc) =>
        db.PatientSymptomEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
            entry.ReportedAtUtc >= fromUtc.UtcDateTime && entry.ReportedAtUtc <= toUtc.UtcDateTime);

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

    private bool IsOwningPatient(Guid patientId) =>
        ConsultationAccess.TryGetIdentity(User, out var identity) &&
        identity.Role == ApiParticipantRole.Patient && identity.UserId == patientId;

    private static bool TryValidateRange(DateTimeOffset fromUtc, DateTimeOffset toUtc, out ProblemDetails error)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > MaximumRange)
        {
            error = new ProblemDetails { Title = "Geçersiz tarih aralığı.", Detail = "fromUtc ve toUtc geçerli olmalı; aralık 90 günü aşmamalıdır." };
            return false;
        }
        error = new ProblemDetails();
        return true;
    }

    private static PatientSymptomResponse ToResponse(PatientSymptomEntry entry) =>
        new(entry.Id, entry.PatientId, entry.Symptom, entry.Severity, entry.Notes, entry.ReportedAtUtc, entry.CreatedAt);
}

public sealed record CreatePatientSymptomRequest(string Symptom, int Severity, string? Notes, DateTimeOffset ReportedAtUtc);
public sealed record UpdatePatientSymptomRequest(string Symptom, int Severity, string? Notes, DateTimeOffset ReportedAtUtc);
public sealed record PatientSymptomResponse(Guid Id, Guid PatientId, string Symptom, int Severity, string? Notes, DateTime ReportedAtUtc, DateTime CreatedAtUtc);
public sealed record PatientSymptomsPage(Guid PatientId, DateTime FromUtc, DateTime ToUtc, int Page, int PageSize, int TotalCount, IReadOnlyList<PatientSymptomResponse> Items);
public sealed record PatientSymptomFrequency(string Symptom, int Count);
public sealed record PatientSymptomSummary(Guid PatientId, DateTime FromUtc, DateTime ToUtc, int Count, double? AverageSeverity, IReadOnlyList<PatientSymptomFrequency> MostFrequentSymptoms, string Disclaimer);
public sealed record PatientSymptomDailyTrend(DateTime DateUtc, int Count, double AverageSeverity, int MaximumSeverity);
public sealed record PatientSymptomTrends(Guid PatientId, DateTime FromUtc, DateTime ToUtc, IReadOnlyList<PatientSymptomDailyTrend> Days, string Disclaimer);

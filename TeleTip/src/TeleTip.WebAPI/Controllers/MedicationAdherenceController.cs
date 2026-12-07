using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Reçete bazlı doz günlüğü ve kullanıcının kaydettiği ilaç olaylarının özetlerini sunar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/medication-adherence")]
public sealed class MedicationAdherenceController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);
    private const int MaximumPageSize = 100;

    /// <summary>Belirtilen tarih aralığındaki doz kayıtlarını sayfalı olarak listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetEntries(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MedicationAdherenceStatus? status = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("page en az 1, pageSize 1 ile 100 arasında olmalıdır.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = db.MedicationAdherenceEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
            entry.ScheduledAtUtc >= fromUtc.UtcDateTime && entry.ScheduledAtUtc <= toUtc.UtcDateTime);
        if (status.HasValue)
            query = query.Where(entry => entry.Status == status.Value);
        var totalCount = await query.CountAsync(ct);
        var items = await query.OrderByDescending(entry => entry.ScheduledAtUtc).ThenByDescending(entry => entry.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new MedicationAdherencePage(patientId, page, pageSize, totalCount, items,
            "Kayıtlar kullanıcının bildirdiği doz olaylarıdır; kayıt yokluğu dozun atlandığını kanıtlamaz."));
    }

    /// <summary>Hastanın kendi reçetesi için alınan, geciken veya atlanan doz olayını kaydeder.</summary>
    [HttpPost]
    public async Task<IActionResult> CreateEntry(Guid patientId, CreateMedicationAdherenceRequest request, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var prescription = await GetAuthorizedPrescription(patientId, request.PrescriptionId, ct);
        if (prescription is null)
            return NotFound();
        if (prescription.ExpiresAt is DateTime expiresAt && expiresAt < DateTime.UtcNow)
            return Conflict("Süresi dolmuş reçete için yeni doz kaydı eklenemez.");
        if (await db.MedicationAdherenceEntries.AnyAsync(entry => entry.PrescriptionId == prescription.Id &&
                entry.ScheduledAtUtc == request.ScheduledAtUtc.UtcDateTime, ct))
            return Conflict("Bu reçete ve planlanan zaman için zaten doz kaydı var.");
        var result = MedicationAdherenceEntry.Create(patientId, prescription.Id, request.Status,
            request.ScheduledAtUtc.UtcDateTime, request.RecordedAtUtc.UtcDateTime, request.Notes);
        if (result.IsFailure)
            return BadRequest(result.Error);
        var entry = result.Value;
        db.MedicationAdherenceEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetEntry), new { patientId, entryId = entry.Id }, entry);
    }

    /// <summary>Günlük olay adetlerini ve kaydedilen dozların durum dağılımını özetler.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var entries = db.MedicationAdherenceEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
            entry.ScheduledAtUtc >= fromUtc.UtcDateTime && entry.ScheduledAtUtc <= toUtc.UtcDateTime);
        var total = await entries.CountAsync(ct);
        var counts = await entries.GroupBy(entry => entry.Status)
            .Select(group => new MedicationAdherenceStatusCount(group.Key, group.Count()))
            .ToListAsync(ct);
        return Ok(new MedicationAdherenceSummary(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime,
            total, counts, "Özet yalnızca kaydedilmiş olayları kapsar ve klinik uyum değerlendirmesi değildir."));
    }

    /// <summary>Doz olaylarını gün bazında takvim görünümünde gruplar.</summary>
    [HttpGet("calendar")]
    public async Task<IActionResult> GetCalendar(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var days = await db.MedicationAdherenceEntries.AsNoTracking()
            .Where(entry => entry.PatientId == patientId && entry.ScheduledAtUtc >= fromUtc.UtcDateTime &&
                entry.ScheduledAtUtc <= toUtc.UtcDateTime)
            .GroupBy(entry => entry.ScheduledAtUtc.Date)
            .Select(group => new MedicationAdherenceDay(group.Key, group.Count(),
                group.Count(entry => entry.Status == MedicationAdherenceStatus.Taken),
                group.Count(entry => entry.Status == MedicationAdherenceStatus.Delayed),
                group.Count(entry => entry.Status == MedicationAdherenceStatus.Skipped)))
            .OrderBy(item => item.DateUtc).ToListAsync(ct);
        return Ok(new MedicationAdherenceCalendar(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, days));
    }

    /// <summary>Kaydedilen ilaç olaylarının durum ve zaman eğilimini döndürür.</summary>
    [HttpGet("trends")]
    public async Task<IActionResult> GetTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var trends = await db.MedicationAdherenceEntries.AsNoTracking()
            .Where(entry => entry.PatientId == patientId && entry.ScheduledAtUtc >= fromUtc.UtcDateTime &&
                entry.ScheduledAtUtc <= toUtc.UtcDateTime)
            .GroupBy(entry => new { entry.ScheduledAtUtc.Date, entry.Status })
            .Select(group => new MedicationAdherenceTrend(group.Key.Date, group.Key.Status, group.Count()))
            .OrderBy(item => item.DateUtc).ThenBy(item => item.Status).ToListAsync(ct);
        return Ok(trends);
    }

    /// <summary>Hastanın halen geçerli reçetelerini listeler.</summary>
    [HttpGet("medications")]
    public async Task<IActionResult> GetActiveMedications(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var now = DateTime.UtcNow;
        var query = db.Prescriptions.AsNoTracking().Where(item => item.PatientId == patientId &&
            (item.ExpiresAt == null || item.ExpiresAt >= now));
        if (ConsultationAccess.TryGetIdentity(User, out var identity) && identity.Role == ApiParticipantRole.Doctor)
            query = query.Where(item => item.DoctorId == identity.UserId);
        return Ok(await query.OrderBy(item => item.MedicationName).ToListAsync(ct));
    }

    /// <summary>Bir reçeteye ait doz kayıtlarını tarih sıralı olarak listeler.</summary>
    [HttpGet("prescriptions/{prescriptionId:guid}")]
    public async Task<IActionResult> GetPrescriptionEntries(Guid patientId, Guid prescriptionId,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("page en az 1, pageSize 1 ile 100 arasında olmalıdır.");
        if (await GetAuthorizedPrescription(patientId, prescriptionId, ct) is null)
            return NotFound();
        var query = db.MedicationAdherenceEntries.AsNoTracking()
            .Where(entry => entry.PatientId == patientId && entry.PrescriptionId == prescriptionId);
        var totalCount = await query.CountAsync(ct);
        var items = await query.OrderByDescending(entry => entry.ScheduledAtUtc).ThenByDescending(entry => entry.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new MedicationPrescriptionEntriesPage(prescriptionId, page, pageSize, totalCount, items));
    }

    /// <summary>Bir reçete için alınan, geciken ve atlanan kayıt sayılarını döndürür.</summary>
    [HttpGet("prescriptions/{prescriptionId:guid}/summary")]
    public async Task<IActionResult> GetPrescriptionSummary(Guid patientId, Guid prescriptionId, CancellationToken ct)
    {
        if (await GetAuthorizedPrescription(patientId, prescriptionId, ct) is null)
            return NotFound();
        var entries = db.MedicationAdherenceEntries.AsNoTracking()
            .Where(entry => entry.PatientId == patientId && entry.PrescriptionId == prescriptionId);
        var counts = await entries.GroupBy(entry => entry.Status)
            .Select(group => new MedicationAdherenceStatusCount(group.Key, group.Count()))
            .ToListAsync(ct);
        return Ok(new { prescriptionId, total = counts.Sum(item => item.Count), statuses = counts,
            disclaimer = "Bu dağılım kullanıcının kaydettiği olayları gösterir; doz planı veya klinik uyum skoru değildir." });
    }

    /// <summary>Tek bir doz günlüğü kaydını döndürür.</summary>
    [HttpGet("{entryId:guid}")]
    public async Task<IActionResult> GetEntry(Guid patientId, Guid entryId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var entry = await db.MedicationAdherenceEntries.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null || await GetAuthorizedPrescription(patientId, entry.PrescriptionId, ct) is null)
            return NotFound();
        return Ok(entry);
    }

    /// <summary>Hastanın kendi kayıtlı doz olayını düzeltmesini sağlar.</summary>
    [HttpPut("{entryId:guid}")]
    public async Task<IActionResult> UpdateEntry(Guid patientId, Guid entryId, UpdateMedicationAdherenceRequest request, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var entry = await db.MedicationAdherenceEntries
            .FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null || await GetAuthorizedPrescription(patientId, entry.PrescriptionId, ct) is null)
            return NotFound();
        var result = entry.Update(request.Status, request.ScheduledAtUtc.UtcDateTime,
            request.RecordedAtUtc.UtcDateTime, request.Notes);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(entry);
    }

    /// <summary>Hastanın kendi doz günlüğü kaydını geri alınabilir biçimde siler.</summary>
    [HttpDelete("{entryId:guid}")]
    public async Task<IActionResult> DeleteEntry(Guid patientId, Guid entryId, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var entry = await db.MedicationAdherenceEntries
            .FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null || await GetAuthorizedPrescription(patientId, entry.PrescriptionId, ct) is null)
            return NotFound();
        entry.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Hastanın bir doz olayını alınmış olarak işaretlemesini sağlar.</summary>
    [HttpPost("{entryId:guid}/confirm")]
    public Task<IActionResult> ConfirmTaken(Guid patientId, Guid entryId, CancellationToken ct) => SetEntryStatus(patientId, entryId, MedicationAdherenceStatus.Taken, ct);

    /// <summary>Hastanın bir doz olayını atlanmış olarak işaretlemesini sağlar.</summary>
    [HttpPost("{entryId:guid}/skip")]
    public Task<IActionResult> MarkSkipped(Guid patientId, Guid entryId, CancellationToken ct) => SetEntryStatus(patientId, entryId, MedicationAdherenceStatus.Skipped, ct);

    /// <summary>Bugün planlanan doz olaylarını listeler.</summary>
    [HttpGet("today")]
    public async Task<IActionResult> GetToday(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var today = DateTime.UtcNow.Date;
        var tomorrow = today.AddDays(1);
        return Ok(await GetEntriesInRange(patientId, today, tomorrow, ct));
    }

    /// <summary>Atlandığı kaydedilen doz olaylarını son 90 güne göre listeler.</summary>
    [HttpGet("skipped")]
    public async Task<IActionResult> GetSkipped(Guid patientId, [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc, CancellationToken ct)
    {
        var to = toUtc ?? DateTimeOffset.UtcNow;
        var from = fromUtc ?? to.AddDays(-30);
        if (!TryValidateRange(from, to, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        return Ok(await db.MedicationAdherenceEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
                entry.Status == MedicationAdherenceStatus.Skipped && entry.ScheduledAtUtc >= from.UtcDateTime &&
                entry.ScheduledAtUtc <= to.UtcDateTime)
            .OrderByDescending(entry => entry.ScheduledAtUtc).Take(500).ToListAsync(ct));
    }

    /// <summary>Geciktiği kaydedilen doz olaylarını son 90 güne göre listeler.</summary>
    [HttpGet("delayed")]
    public async Task<IActionResult> GetDelayed(Guid patientId, [FromQuery] DateTimeOffset? fromUtc,
        [FromQuery] DateTimeOffset? toUtc, CancellationToken ct)
    {
        var to = toUtc ?? DateTimeOffset.UtcNow;
        var from = fromUtc ?? to.AddDays(-30);
        if (!TryValidateRange(from, to, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        return Ok(await db.MedicationAdherenceEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
                entry.Status == MedicationAdherenceStatus.Delayed && entry.ScheduledAtUtc >= from.UtcDateTime &&
                entry.ScheduledAtUtc <= to.UtcDateTime)
            .OrderByDescending(entry => entry.ScheduledAtUtc).Take(500).ToListAsync(ct));
    }

    /// <summary>Haftalık, kullanıcı tarafından kaydedilen doz olaylarının dağılımını döndürür.</summary>
    [HttpGet("reports/weekly")]
    public Task<IActionResult> GetWeeklyReport(Guid patientId, [FromQuery] DateOnly weekStarting,
        CancellationToken ct) => GetPeriodReport(patientId, weekStarting.ToDateTime(TimeOnly.MinValue), 7, ct);

    /// <summary>Aylık, kullanıcı tarafından kaydedilen doz olaylarının dağılımını döndürür.</summary>
    [HttpGet("reports/monthly")]
    public Task<IActionResult> GetMonthlyReport(Guid patientId, [FromQuery] int year, [FromQuery] int month,
        CancellationToken ct)
    {
        if (year is < 2000 or > 2100 || month is < 1 or > 12)
            return Task.FromResult<IActionResult>(BadRequest("Yıl veya ay geçersiz."));
        var start = new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc);
        return GetPeriodReport(patientId, start, DateTime.DaysInMonth(year, month), ct);
    }

    private async Task<IActionResult> SetEntryStatus(Guid patientId, Guid entryId, MedicationAdherenceStatus status, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();
        var entry = await db.MedicationAdherenceEntries.FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (entry is null || await GetAuthorizedPrescription(patientId, entry.PrescriptionId, ct) is null)
            return NotFound();
        var result = entry.Update(status, entry.ScheduledAtUtc, DateTime.UtcNow, entry.Notes);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(entry);
    }

    private async Task<IActionResult> GetPeriodReport(Guid patientId, DateTime start, int days, CancellationToken ct)
    {
        var from = DateTime.SpecifyKind(start, DateTimeKind.Utc);
        var to = from.AddDays(days);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var counts = await db.MedicationAdherenceEntries.AsNoTracking()
            .Where(entry => entry.PatientId == patientId && entry.ScheduledAtUtc >= from && entry.ScheduledAtUtc < to)
            .GroupBy(entry => entry.Status).Select(group => new MedicationAdherenceStatusCount(group.Key, group.Count()))
            .ToListAsync(ct);
        return Ok(new MedicationAdherencePeriodReport(patientId, from, to, counts.Sum(item => item.Count), counts,
            "Rapor kayıtlı olayların dönemsel dağılımıdır; reçete edilen doz planı içermediğinden uyum oranı hesaplamaz."));
    }

    private async Task<List<MedicationAdherenceEntry>> GetEntriesInRange(Guid patientId, DateTime from, DateTime to, CancellationToken ct) =>
        await db.MedicationAdherenceEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
                entry.ScheduledAtUtc >= from && entry.ScheduledAtUtc < to)
            .OrderBy(entry => entry.ScheduledAtUtc).Take(500).ToListAsync(ct);

    private async Task<Prescription?> GetAuthorizedPrescription(Guid patientId, Guid prescriptionId, CancellationToken ct)
    {
        var prescription = await db.Prescriptions.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == prescriptionId && item.PatientId == patientId, ct);
        if (prescription is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct) ||
            (identity.Role == ApiParticipantRole.Doctor && prescription.DoctorId != identity.UserId))
            return null;
        return prescription;
    }

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

    private bool IsOwningPatient(Guid patientId) =>
        ConsultationAccess.TryGetIdentity(User, out var identity) &&
        identity.Role == ApiParticipantRole.Patient && identity.UserId == patientId;

    private static bool TryValidateRange(DateTimeOffset fromUtc, DateTimeOffset toUtc, out string error)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > MaximumRange)
        {
            error = "Tarih aralığı geçersiz veya 90 günden uzun.";
            return false;
        }
        error = string.Empty;
        return true;
    }
}

public sealed record CreateMedicationAdherenceRequest(Guid PrescriptionId, MedicationAdherenceStatus Status,
    DateTimeOffset ScheduledAtUtc, DateTimeOffset RecordedAtUtc, string? Notes);
public sealed record UpdateMedicationAdherenceRequest(MedicationAdherenceStatus Status,
    DateTimeOffset ScheduledAtUtc, DateTimeOffset RecordedAtUtc, string? Notes);
public sealed record MedicationAdherencePage(Guid PatientId, int Page, int PageSize, int TotalCount,
    IReadOnlyList<MedicationAdherenceEntry> Items, string Disclaimer);
public sealed record MedicationPrescriptionEntriesPage(Guid PrescriptionId, int Page, int PageSize, int TotalCount,
    IReadOnlyList<MedicationAdherenceEntry> Items);
public sealed record MedicationAdherenceStatusCount(MedicationAdherenceStatus Status, int Count);
public sealed record MedicationAdherenceSummary(Guid PatientId, DateTime FromUtc, DateTime ToUtc, int TotalEvents,
    IReadOnlyList<MedicationAdherenceStatusCount> StatusCounts, string Disclaimer);
public sealed record MedicationAdherenceDay(DateTime DateUtc, int Total, int Taken, int Delayed, int Skipped);
public sealed record MedicationAdherenceCalendar(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    IReadOnlyList<MedicationAdherenceDay> Days);
public sealed record MedicationAdherenceTrend(DateTime DateUtc, MedicationAdherenceStatus Status, int Count);
public sealed record MedicationAdherencePeriodReport(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    int TotalEvents, IReadOnlyList<MedicationAdherenceStatusCount> StatusCounts, string Disclaimer);

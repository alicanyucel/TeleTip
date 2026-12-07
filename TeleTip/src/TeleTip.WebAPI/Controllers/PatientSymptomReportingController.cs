using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın belirti günlüğünü takvim, sıklık ve dışa aktarma görünümleriyle sunar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/symptoms")]
public sealed class PatientSymptomReportingController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);

    /// <summary>En güncel belirti kayıtlarını listeler.</summary>
    [HttpGet("latest")]
    public async Task<IActionResult> GetLatest(Guid patientId, [FromQuery] int take = 20, CancellationToken ct = default)
    {
        if (take is < 1 or > 100)
            return BadRequest("take 1 ile 100 arasında olmalıdır.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        return Ok(await db.PatientSymptomEntries.AsNoTracking().Where(item => item.PatientId == patientId)
            .OrderByDescending(item => item.ReportedAtUtc).ThenByDescending(item => item.Id).Take(take)
            .Select(ToResponse()).ToListAsync(ct));
    }

    /// <summary>Belirti adına göre tarih aralığı ve sayfalama ile arama yapar.</summary>
    [HttpGet("by-name/{symptom}")]
    public async Task<IActionResult> GetByName(Guid patientId, string symptom,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(symptom) || symptom.Length > 120 || !TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest("Belirti adı veya tarih aralığı geçersiz.");
        if (page < 1 || pageSize is < 1 or > 100 || page > int.MaxValue / pageSize)
            return BadRequest("Sayfalama bilgisi geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = db.PatientSymptomEntries.AsNoTracking().Where(item => item.PatientId == patientId &&
            item.Symptom == symptom.Trim() && item.ReportedAtUtc >= fromUtc.UtcDateTime && item.ReportedAtUtc <= toUtc.UtcDateTime);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.ReportedAtUtc).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).Select(ToResponse()).ToListAsync(ct);
        return Ok(new PatientSymptomsPage(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, page, pageSize, total, items));
    }

    /// <summary>Belirli şiddet seviyesindeki belirti kayıtlarını tarih aralığıyla listeler.</summary>
    [HttpGet("severity/{severity:int}")]
    public async Task<IActionResult> GetBySeverity(Guid patientId, int severity,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (severity is < 1 or > 10 || !TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest("Şiddet seviyesi veya tarih aralığı geçersiz.");
        if (page < 1 || pageSize is < 1 or > 100 || page > int.MaxValue / pageSize)
            return BadRequest("Sayfalama bilgisi geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = db.PatientSymptomEntries.AsNoTracking().Where(item => item.PatientId == patientId &&
            item.Severity == severity && item.ReportedAtUtc >= fromUtc.UtcDateTime && item.ReportedAtUtc <= toUtc.UtcDateTime);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.ReportedAtUtc).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).Select(ToResponse()).ToListAsync(ct);
        return Ok(new PatientSymptomsPage(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, page, pageSize, total, items));
    }

    /// <summary>Günlük belirti kayıt adetlerini ve ortalama şiddeti takvim görünümünde verir.</summary>
    [HttpGet("calendar")]
    public async Task<IActionResult> GetCalendar(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var days = await GetRange(patientId, fromUtc, toUtc).GroupBy(item => item.ReportedAtUtc.Date)
            .Select(group => new PatientSymptomCalendarDay(group.Key, group.Count(),
                group.Average(item => item.Severity), group.Max(item => item.Severity)))
            .OrderBy(item => item.DateUtc).ToListAsync(ct);
        return Ok(days);
    }

    /// <summary>Aylık kayıt adedi ve ortalama şiddet eğilimini döndürür.</summary>
    [HttpGet("monthly-trends")]
    public async Task<IActionResult> GetMonthlyTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var trends = await GetRange(patientId, fromUtc, toUtc)
            .GroupBy(item => new { item.ReportedAtUtc.Year, item.ReportedAtUtc.Month })
            .Select(group => new PatientSymptomMonthlyTrend(group.Key.Year, group.Key.Month, group.Count(),
                group.Average(item => item.Severity), group.Max(item => item.Severity)))
            .OrderBy(item => item.Year).ThenBy(item => item.Month).ToListAsync(ct);
        return Ok(new PatientSymptomMonthlyTrends(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, trends,
            "Aylık değerler yalnızca kaydedilmiş belirti bildirimlerini özetler."));
    }

    /// <summary>En sık kaydedilen belirtileri ve kayıt adetlerini listeler.</summary>
    [HttpGet("top-symptoms")]
    public async Task<IActionResult> GetTopSymptoms(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] int take = 10, CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error) || take is < 1 or > 50)
            return BadRequest("Tarih aralığı veya take değeri geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var items = await GetRange(patientId, fromUtc, toUtc).GroupBy(entry => entry.Symptom)
            .Select(group => new PatientSymptomFrequency(group.Key, group.Count()))
            .OrderByDescending(item => item.Count).ThenBy(item => item.Symptom).Take(take).ToListAsync(ct);
        return Ok(items);
    }

    /// <summary>Şiddeti en az 8 olarak kaydedilen olayları listeler; bu görünüm acil triyaj değildir.</summary>
    [HttpGet("high-severity")]
    public async Task<IActionResult> GetHighSeverity(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] int take = 100, CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error) || take is < 1 or > 500)
            return BadRequest("Tarih aralığı veya take değeri geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var items = await GetRange(patientId, fromUtc, toUtc).Where(item => item.Severity >= 8)
            .OrderByDescending(item => item.Severity).ThenByDescending(item => item.ReportedAtUtc)
            .Take(take).Select(ToResponse()).ToListAsync(ct);
        return Ok(new PatientHighSeveritySymptoms(patientId, items,
            "Bu filtre hastanın bildirimlerini sıralar; acil durum değerlendirmesi değildir. Acil belirtilerde yerel acil servise başvurun."));
    }

    /// <summary>Belirtilerin toplam adedini ve şiddet ortalamasını tarih aralığı için döndürür.</summary>
    [HttpGet("counts")]
    public async Task<IActionResult> GetCounts(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = GetRange(patientId, fromUtc, toUtc);
        var count = await query.CountAsync(ct);
        var average = count == 0 ? (double?)null : await query.AverageAsync(item => (double)item.Severity, ct);
        var activeDays = await query.Select(item => item.ReportedAtUtc.Date).Distinct().CountAsync(ct);
        return Ok(new PatientSymptomCounts(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, count, activeDays, average));
    }

    /// <summary>Belirti adının tekrar sıklığı, aktif gün adedi ve son bildirimini verir.</summary>
    [HttpGet("frequency/{symptom}")]
    public async Task<IActionResult> GetFrequency(Guid patientId, string symptom,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(symptom) || symptom.Length > 120 || !TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest("Belirti adı veya tarih aralığı geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = GetRange(patientId, fromUtc, toUtc).Where(item => item.Symptom == symptom.Trim());
        var count = await query.CountAsync(ct);
        var activeDays = await query.Select(item => item.ReportedAtUtc.Date).Distinct().CountAsync(ct);
        var lastReportedAt = await query.Select(item => (DateTime?)item.ReportedAtUtc).MaxAsync(ct);
        var averageSeverity = count == 0 ? (double?)null : await query.AverageAsync(item => (double)item.Severity, ct);
        return Ok(new PatientSymptomFrequencyDetail(symptom.Trim(), count, activeDays, averageSeverity, lastReportedAt));
    }

    /// <summary>En eski belirti kayıtlarını zaman sıralı olarak listeler.</summary>
    [HttpGet("oldest")]
    public async Task<IActionResult> GetOldest(Guid patientId, [FromQuery] int take = 20, CancellationToken ct = default)
    {
        if (take is < 1 or > 100)
            return BadRequest("take 1 ile 100 arasında olmalıdır.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        return Ok(await db.PatientSymptomEntries.AsNoTracking().Where(item => item.PatientId == patientId)
            .OrderBy(item => item.ReportedAtUtc).ThenBy(item => item.Id).Take(take)
            .Select(ToResponse()).ToListAsync(ct));
    }

    /// <summary>Şiddet seviyelerine göre kayıt dağılımını listeler.</summary>
    [HttpGet("severity-distribution")]
    public async Task<IActionResult> GetSeverityDistribution(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var distribution = await GetRange(patientId, fromUtc, toUtc).GroupBy(item => item.Severity)
            .Select(group => new PatientSymptomSeverityCount(group.Key, group.Count()))
            .OrderBy(item => item.Severity).ToListAsync(ct);
        return Ok(distribution);
    }

    /// <summary>Yetkili kullanıcının belirti kayıtlarını CSV olarak dışa aktarmasını sağlar.</summary>
    [HttpGet("export")]
    public async Task<IActionResult> Export(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var entries = await GetRange(patientId, fromUtc, toUtc).OrderBy(item => item.ReportedAtUtc)
            .Take(5000).ToListAsync(ct);
        var csv = new StringBuilder("ReportedAtUtc,Symptom,Severity,Notes\r\n");
        foreach (var entry in entries)
            csv.Append(entry.ReportedAtUtc.ToString("O", System.Globalization.CultureInfo.InvariantCulture)).Append(',')
                .Append(CsvCell(entry.Symptom)).Append(',').Append(entry.Severity).Append(',')
                .Append(CsvCell(entry.Notes)).Append("\r\n");
        return File(Encoding.UTF8.GetBytes(csv.ToString()), "text/csv; charset=utf-8", $"symptoms-{patientId:D}.csv");
    }

    private IQueryable<PatientSymptomEntry> GetRange(Guid patientId, DateTimeOffset fromUtc, DateTimeOffset toUtc) =>
        db.PatientSymptomEntries.AsNoTracking().Where(item => item.PatientId == patientId &&
            item.ReportedAtUtc >= fromUtc.UtcDateTime && item.ReportedAtUtc <= toUtc.UtcDateTime);

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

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

    private static System.Linq.Expressions.Expression<Func<PatientSymptomEntry, PatientSymptomResponse>> ToResponse() =>
        entry => new PatientSymptomResponse(entry.Id, entry.PatientId, entry.Symptom, entry.Severity,
            entry.Notes, entry.ReportedAtUtc, entry.CreatedAt);

    private static string CsvCell(string? value)
    {
        if (string.IsNullOrEmpty(value))
            return string.Empty;
        var safeValue = value.Length > 0 && value[0] is '=' or '+' or '-' or '@' ? "'" + value : value;
        return '"' + safeValue.Replace("\"", "\"\"", StringComparison.Ordinal) + '"';
    }
}

public sealed record PatientSymptomCalendarDay(DateTime DateUtc, int Count, double AverageSeverity, int MaximumSeverity);
public sealed record PatientSymptomMonthlyTrend(int Year, int Month, int Count, double AverageSeverity, int MaximumSeverity);
public sealed record PatientSymptomMonthlyTrends(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    IReadOnlyList<PatientSymptomMonthlyTrend> Months, string Disclaimer);
public sealed record PatientHighSeveritySymptoms(Guid PatientId, IReadOnlyList<PatientSymptomResponse> Items, string Disclaimer);
public sealed record PatientSymptomCounts(Guid PatientId, DateTime FromUtc, DateTime ToUtc, int TotalCount,
    int ActiveDays, double? AverageSeverity);
public sealed record PatientSymptomFrequencyDetail(string Symptom, int Count, int ActiveDays,
    double? AverageSeverity, DateTime? LastReportedAtUtc);
public sealed record PatientSymptomSeverityCount(int Severity, int Count);

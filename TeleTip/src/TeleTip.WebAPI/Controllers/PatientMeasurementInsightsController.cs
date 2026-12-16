using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın kaydettiği ölçümleri zaman ve ölçüm türüne göre raporlar; klinik yorum üretmez.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/measurement-insights")]
public sealed class PatientMeasurementInsightsController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);
    private const int MaximumPageSize = 100;

    /// <summary>Her ölçüm türü için hastanın en son kaydını döndürür.</summary>
    [HttpGet("latest")]
    public async Task<IActionResult> GetLatest(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var latest = await Query(patientId).GroupBy(item => item.Type)
            .Select(group => group.OrderByDescending(item => item.MeasuredAt).ThenByDescending(item => item.Id).First())
            .ToListAsync(ct);
        return Ok(latest);
    }

    /// <summary>Seçilen ölçüm türünün en son kaydını döndürür.</summary>
    [HttpGet("latest/{type}")]
    public async Task<IActionResult> GetLatestByType(Guid patientId, MeasurementType type, CancellationToken ct)
    {
        if (!Enum.IsDefined(type))
            return BadRequest("Ölçüm türü geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var item = await Query(patientId).Where(measurement => measurement.Type == type)
            .OrderByDescending(measurement => measurement.MeasuredAt).ThenByDescending(measurement => measurement.Id)
            .FirstOrDefaultAsync(ct);
        return item is null ? NotFound() : Ok(item);
    }

    /// <summary>Tarih aralığındaki ölçümleri sayfalı olarak listeler.</summary>
    [HttpGet("range")]
    public async Task<IActionResult> GetRange(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MeasurementType? type = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("page en az 1, pageSize 1 ile 100 arasında olmalıdır.");
        if (type.HasValue && !Enum.IsDefined(type.Value))
            return BadRequest("Ölçüm türü geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = Query(patientId).Where(item => item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.MeasuredAt).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new MeasurementInsightsPage(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, page, pageSize, total, items));
    }

    /// <summary>Ölçüm türü başına kayıt sayısı, ortalama ve aralık özetini verir.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var aggregates = await Query(patientId).Where(item => item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime)
            .GroupBy(item => new { item.Type, item.Unit })
            .Select(group => new {
                group.Key.Type, group.Key.Unit, Count = group.Count(),
                Average = group.Average(item => item.Value), Minimum = group.Min(item => item.Value),
                Maximum = group.Max(item => item.Value), FirstAtUtc = group.Min(item => item.MeasuredAt),
                LastAtUtc = group.Max(item => item.MeasuredAt)
            })
            .OrderBy(item => item.Type).ThenBy(item => item.Unit).ToListAsync(ct);
        var rows = aggregates.Select(item => new MeasurementTypeSummary(item.Type, item.Unit, item.Count,
            item.Average, item.Minimum, item.Maximum, item.FirstAtUtc, item.LastAtUtc)).ToList();
        return Ok(new MeasurementSummaryResponse(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, rows,
            "İstatistikler kaydedilen ölçümlerin betimleyici özetidir; tıbbi yorum veya tanı değildir."));
    }

    /// <summary>Günlük ölçüm sayısı ve ortalama değer eğilimini döndürür.</summary>
    [HttpGet("trends/daily")]
    public Task<IActionResult> GetDailyTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MeasurementType? type, CancellationToken ct) =>
        GetTrends(patientId, fromUtc, toUtc, type, MeasurementBucket.Daily, ct);

    /// <summary>Haftalık ölçüm sayısı ve ortalama değer eğilimini döndürür.</summary>
    [HttpGet("trends/weekly")]
    public Task<IActionResult> GetWeeklyTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MeasurementType? type, CancellationToken ct) =>
        GetTrends(patientId, fromUtc, toUtc, type, MeasurementBucket.Weekly, ct);

    /// <summary>Aylık ölçüm sayısı ve ortalama değer eğilimini döndürür.</summary>
    [HttpGet("trends/monthly")]
    public Task<IActionResult> GetMonthlyTrends(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MeasurementType? type, CancellationToken ct) =>
        GetTrends(patientId, fromUtc, toUtc, type, MeasurementBucket.Monthly, ct);

    /// <summary>Günleri ölçüm türü bazında takvim görünümünde gruplar.</summary>
    [HttpGet("calendar")]
    public async Task<IActionResult> GetCalendar(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, [FromQuery] MeasurementType? type, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (type.HasValue && !Enum.IsDefined(type.Value))
            return BadRequest("Ölçüm türü geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = Query(patientId).Where(item => item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        var calendar = await query.GroupBy(item => new { Date = item.MeasuredAt.Date, item.Type, item.Unit })
            .Select(group => new MeasurementCalendarDay(group.Key.Date, group.Key.Type, group.Key.Unit,
                group.Count(), group.Average(item => item.Value), group.Min(item => item.Value), group.Max(item => item.Value)))
            .OrderBy(item => item.DateUtc).ThenBy(item => item.Type).ToListAsync(ct);
        return Ok(calendar);
    }

    /// <summary>Ölçüm türlerinin aralık içindeki veri kapsamını gösterir.</summary>
    [HttpGet("coverage")]
    public async Task<IActionResult> GetCoverage(Guid patientId, [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var coverage = await Query(patientId).Where(item => item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime)
            .GroupBy(item => item.Type)
            .Select(group => new MeasurementCoverage(group.Key, group.Count(), group.Select(item => item.MeasuredAt.Date).Distinct().Count(),
                group.Min(item => item.MeasuredAt), group.Max(item => item.MeasuredAt)))
            .OrderBy(item => item.Type).ToListAsync(ct);
        return Ok(new MeasurementCoverageResponse(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime, coverage));
    }

    /// <summary>Seçilen ölçüm türünün minimum ve maksimum kayıtlarını getirir.</summary>
    [HttpGet("extrema/{type}")]
    public async Task<IActionResult> GetExtrema(Guid patientId, MeasurementType type,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!Enum.IsDefined(type) || !TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest("Ölçüm türü veya tarih aralığı geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = Query(patientId).Where(item => item.Type == type && item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime);
        var minimum = await query.OrderBy(item => item.Value).ThenBy(item => item.MeasuredAt).FirstOrDefaultAsync(ct);
        var maximum = await query.OrderByDescending(item => item.Value).ThenByDescending(item => item.MeasuredAt).FirstOrDefaultAsync(ct);
        return Ok(new MeasurementExtrema(type, minimum, maximum));
    }

    /// <summary>Seçilen ölçüm türündeki değişkenliği betimleyici standart sapmayla özetler.</summary>
    [HttpGet("variability/{type}")]
    public async Task<IActionResult> GetVariability(Guid patientId, MeasurementType type,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!Enum.IsDefined(type) || !TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest("Ölçüm türü veya tarih aralığı geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var values = await Query(patientId).Where(item => item.Type == type && item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime)
            .OrderBy(item => item.MeasuredAt).Select(item => item.Value).Take(2000).ToListAsync(ct);
        if (values.Count == 0)
            return Ok(new MeasurementVariability(type, 0, null, null, false));
        var average = values.Average(value => (double)value);
        var variance = values.Average(value => Math.Pow((double)value - average, 2));
        return Ok(new MeasurementVariability(type, values.Count, average, Math.Sqrt(variance), values.Count == 2000));
    }

    /// <summary>İki tarih döneminin betimleyici ortalamalarını karşılaştırır.</summary>
    [HttpGet("compare")]
    public async Task<IActionResult> ComparePeriods(Guid patientId, [FromQuery] MeasurementType type,
        [FromQuery] DateTimeOffset firstFromUtc, [FromQuery] DateTimeOffset firstToUtc,
        [FromQuery] DateTimeOffset secondFromUtc, [FromQuery] DateTimeOffset secondToUtc, CancellationToken ct)
    {
        if (!Enum.IsDefined(type) || !TryValidateRange(firstFromUtc, firstToUtc, out var firstError) ||
            !TryValidateRange(secondFromUtc, secondToUtc, out var secondError))
            return BadRequest("Ölçüm türü veya karşılaştırma dönemleri geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var first = await GetPeriodAverage(patientId, type, firstFromUtc, firstToUtc, ct);
        var second = await GetPeriodAverage(patientId, type, secondFromUtc, secondToUtc, ct);
        return Ok(new MeasurementPeriodComparison(type, first, second,
            "Dönem karşılaştırması yalnızca kayıtlı değerlerin matematiksel özetidir; klinik değişim yorumu değildir."));
    }

    /// <summary>Hastanın ilişkili cihazlarına göre ölçüm adedi ve son kayıt zamanını döndürür.</summary>
    [HttpGet("devices")]
    public async Task<IActionResult> GetDeviceBreakdown(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var rows = await Query(patientId).Where(item => item.DeviceId != null)
            .GroupBy(item => item.DeviceId)
            .Select(group => new MeasurementDeviceBreakdown(group.Key!.Value, group.Count(), group.Max(item => item.MeasuredAt)))
            .OrderByDescending(item => item.Count).ToListAsync(ct);
        return Ok(rows);
    }

    /// <summary>Bir sağlık cihazının ölçümlerini tarih aralığıyla sayfalı olarak listeler.</summary>
    [HttpGet("devices/{deviceId:guid}")]
    public async Task<IActionResult> GetDeviceMeasurements(Guid patientId, Guid deviceId,
        [FromQuery] DateTimeOffset? fromUtc, [FromQuery] DateTimeOffset? toUtc,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize || fromUtc.HasValue != toUtc.HasValue)
            return BadRequest("Sayfalama veya tarih aralığı geçersiz.");
        if (fromUtc.HasValue && !TryValidateRange(fromUtc.Value, toUtc!.Value, out var error))
            return BadRequest(error);
        if (!await CanAccessPatient(patientId, ct) ||
            !await db.IoTDevices.AsNoTracking().AnyAsync(device => device.Id == deviceId && device.PatientId == patientId, ct))
            return NotFound();
        var query = Query(patientId).Where(item => item.DeviceId == deviceId);
        if (fromUtc.HasValue)
            query = query.Where(item => item.MeasuredAt >= fromUtc.Value.UtcDateTime && item.MeasuredAt <= toUtc!.Value.UtcDateTime);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.MeasuredAt).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new MeasurementInsightsPage(patientId, fromUtc?.UtcDateTime, toUtc?.UtcDateTime, page, pageSize, total, items));
    }

    /// <summary>Kayıtlarda bulunan ölçüm türlerini ve birimlerini listeler.</summary>
    [HttpGet("types")]
    public async Task<IActionResult> GetTypes(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var types = await Query(patientId).GroupBy(item => new { item.Type, item.Unit })
            .Select(group => new MeasurementTypeUnit(group.Key.Type, group.Key.Unit, group.Count()))
            .OrderBy(item => item.Type).ThenBy(item => item.Unit).ToListAsync(ct);
        return Ok(types);
    }

    /// <summary>Belirli bir ölçüm türü için kayıtlardaki birimleri listeler.</summary>
    [HttpGet("units/{type}")]
    public async Task<IActionResult> GetUnits(Guid patientId, MeasurementType type, CancellationToken ct)
    {
        if (!Enum.IsDefined(type))
            return BadRequest("Ölçüm türü geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        return Ok(await Query(patientId).Where(item => item.Type == type).Select(item => item.Unit)
            .Distinct().OrderBy(unit => unit).ToListAsync(ct));
    }

    /// <summary>Hastanın UTC günündeki ölçümlerini en yeniden eskiye sıralar.</summary>
    [HttpGet("today")]
    public async Task<IActionResult> GetToday(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var start = DateTime.UtcNow.Date;
        return Ok(await Query(patientId).Where(item => item.MeasuredAt >= start && item.MeasuredAt < start.AddDays(1))
            .OrderByDescending(item => item.MeasuredAt).ToListAsync(ct));
    }

    /// <summary>Son ölçüm kayıtlarını sayfalı olarak listeler.</summary>
    [HttpGet("recent")]
    public async Task<IActionResult> GetRecent(Guid patientId, [FromQuery] MeasurementType? type = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize || (type.HasValue && !Enum.IsDefined(type.Value)))
            return BadRequest("Ölçüm türü veya sayfalama bilgisi geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = Query(patientId);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.MeasuredAt).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new MeasurementInsightsPage(patientId, null, null, page, pageSize, total, items));
    }

    private async Task<IActionResult> GetTrends(Guid patientId, DateTimeOffset fromUtc, DateTimeOffset toUtc,
        MeasurementType? type, MeasurementBucket bucket, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error) || (type.HasValue && !Enum.IsDefined(type.Value)))
            return BadRequest("Ölçüm türü veya tarih aralığı geçersiz.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = Query(patientId).Where(item => item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        var result = bucket switch
        {
            MeasurementBucket.Daily => await query.GroupBy(item => new { Period = item.MeasuredAt.Date, item.Type, item.Unit })
                .Select(group => new MeasurementTrend(group.Key.Period, group.Key.Type, group.Key.Unit, group.Count(), group.Average(item => item.Value)))
                .OrderBy(item => item.PeriodUtc).ThenBy(item => item.Type).ToListAsync(ct),
            MeasurementBucket.Weekly => await query.GroupBy(item => new { Week = EF.Functions.DateDiffDay(new DateTime(2000, 1, 3), item.MeasuredAt) / 7, item.Type, item.Unit })
                .Select(group => new MeasurementTrend(new DateTime(2000, 1, 3).AddDays(group.Key.Week * 7), group.Key.Type, group.Key.Unit, group.Count(), group.Average(item => item.Value)))
                .OrderBy(item => item.PeriodUtc).ThenBy(item => item.Type).ToListAsync(ct),
            _ => await query.GroupBy(item => new { Period = new DateTime(item.MeasuredAt.Year, item.MeasuredAt.Month, 1), item.Type, item.Unit })
                .Select(group => new MeasurementTrend(group.Key.Period, group.Key.Type, group.Key.Unit, group.Count(), group.Average(item => item.Value)))
                .OrderBy(item => item.PeriodUtc).ThenBy(item => item.Type).ToListAsync(ct)
        };
        return Ok(result);
    }

    private async Task<MeasurementPeriodSummary> GetPeriodAverage(Guid patientId, MeasurementType type,
        DateTimeOffset fromUtc, DateTimeOffset toUtc, CancellationToken ct)
    {
        var query = Query(patientId).Where(item => item.Type == type && item.MeasuredAt >= fromUtc.UtcDateTime && item.MeasuredAt <= toUtc.UtcDateTime);
        var count = await query.CountAsync(ct);
        var average = count == 0 ? (double?)null : await query.AverageAsync(item => (double)item.Value, ct);
        return new MeasurementPeriodSummary(fromUtc.UtcDateTime, toUtc.UtcDateTime, count, average);
    }

    private IQueryable<HealthMeasurement> Query(Guid patientId) =>
        db.HealthMeasurements.AsNoTracking().Where(item => item.PatientId == patientId);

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

    private enum MeasurementBucket { Daily, Weekly, Monthly }
}

public sealed record MeasurementInsightsPage(Guid PatientId, DateTime? FromUtc, DateTime? ToUtc, int Page, int PageSize,
    int TotalCount, IReadOnlyList<HealthMeasurement> Items);
public sealed record MeasurementTypeSummary(MeasurementType Type, string Unit, int Count, decimal Average,
    decimal Minimum, decimal Maximum, DateTime FirstAtUtc, DateTime LastAtUtc);
public sealed record MeasurementSummaryResponse(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    IReadOnlyList<MeasurementTypeSummary> Types, string Disclaimer);
public sealed record MeasurementTrend(DateTime PeriodUtc, MeasurementType Type, string Unit, int Count, decimal Average);
public sealed record MeasurementCalendarDay(DateTime DateUtc, MeasurementType Type, string Unit, int Count,
    decimal Average, decimal Minimum, decimal Maximum);
public sealed record MeasurementCoverage(MeasurementType Type, int Measurements, int DaysWithData,
    DateTime FirstAtUtc, DateTime LastAtUtc);
public sealed record MeasurementCoverageResponse(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    IReadOnlyList<MeasurementCoverage> Types);
public sealed record MeasurementExtrema(MeasurementType Type, HealthMeasurement? Minimum, HealthMeasurement? Maximum);
public sealed record MeasurementVariability(MeasurementType Type, int SampleCount, double? Average,
    double? StandardDeviation, bool IsCapped);
public sealed record MeasurementPeriodSummary(DateTime FromUtc, DateTime ToUtc, int Count, double? Average);
public sealed record MeasurementPeriodComparison(MeasurementType Type, MeasurementPeriodSummary FirstPeriod,
    MeasurementPeriodSummary SecondPeriod, string Disclaimer);
public sealed record MeasurementDeviceBreakdown(Guid DeviceId, int Count, DateTime LastMeasuredAtUtc);
public sealed record MeasurementTypeUnit(MeasurementType Type, string Unit, int Count);

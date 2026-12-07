using System.Text.Json.Serialization;
using MyProject.Domain.Entities;

namespace MyProject.Application.Features.TeleCare;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum MeasurementIntegrityFindingCode
{
    MissingDeviceSource,
    DeviceNotFound,
    DeviceInactive,
    FutureMeasurementTimestamp,
    DelayedMeasurementIngestion,
    ExactDuplicateMeasurement
}

public sealed record MeasurementIntegrityFinding(
    Guid MeasurementId,
    MeasurementType MeasurementType,
    string Unit,
    decimal Value,
    DateTime MeasuredAtUtc,
    DateTime RecordedAtUtc,
    Guid? DeviceId,
    IReadOnlyList<MeasurementIntegrityFindingCode> FindingCodes,
    IReadOnlyList<Guid> ExactDuplicateMeasurementIds);

public sealed record MeasurementIntegrityReport(
    int AnalyzedMeasurementCount,
    int MeasurementsWithFindings,
    int MissingDeviceSourceCount,
    int UnknownDeviceCount,
    int InactiveDeviceCount,
    int FutureTimestampCount,
    int DelayedIngestionCount,
    int ExactDuplicateCount,
    bool FindingsTruncated,
    IReadOnlyList<MeasurementIntegrityFinding> Findings);

public static class MeasurementIntegrityAnalyzer
{
    private const int MaximumReturnedFindings = 500;
    private static readonly TimeSpan FutureTimestampTolerance = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan DelayedIngestionThreshold = TimeSpan.FromDays(7);

    public static MeasurementIntegrityReport Analyze(
        IEnumerable<HealthMeasurement> measurements,
        IReadOnlyDictionary<Guid, bool> knownDeviceActivity,
        DateTime analyzedAtUtc)
    {
        ArgumentNullException.ThrowIfNull(measurements);
        ArgumentNullException.ThrowIfNull(knownDeviceActivity);

        var items = measurements.ToArray();
        var duplicateGroups = items
            .GroupBy(item => new
            {
                item.Type,
                Unit = item.Unit.Trim().ToUpperInvariant(),
                item.Value,
                item.MeasuredAt
            })
            .Where(group => group.Count() > 1)
            .ToDictionary(group => group.Key, group => group.Select(item => item.Id).Order().ToArray());

        var findings = new List<MeasurementIntegrityFinding>();
        var missingDeviceCount = 0;
        var unknownDeviceCount = 0;
        var inactiveDeviceCount = 0;
        var futureTimestampCount = 0;
        var delayedIngestionCount = 0;
        var exactDuplicateCount = 0;
        var measurementsWithFindings = 0;

        foreach (var item in items)
        {
            var codes = new List<MeasurementIntegrityFindingCode>();
            var duplicateIds = Array.Empty<Guid>();

            if (item.DeviceId is not Guid deviceId)
            {
                codes.Add(MeasurementIntegrityFindingCode.MissingDeviceSource);
                missingDeviceCount++;
            }
            else if (!knownDeviceActivity.TryGetValue(deviceId, out var isActive))
            {
                codes.Add(MeasurementIntegrityFindingCode.DeviceNotFound);
                unknownDeviceCount++;
            }
            else if (!isActive)
            {
                codes.Add(MeasurementIntegrityFindingCode.DeviceInactive);
                inactiveDeviceCount++;
            }

            if (item.MeasuredAt > analyzedAtUtc + FutureTimestampTolerance)
            {
                codes.Add(MeasurementIntegrityFindingCode.FutureMeasurementTimestamp);
                futureTimestampCount++;
            }
            if (item.MeasuredAt < item.CreatedAt - DelayedIngestionThreshold)
            {
                codes.Add(MeasurementIntegrityFindingCode.DelayedMeasurementIngestion);
                delayedIngestionCount++;
            }

            var duplicateKey = new
            {
                item.Type,
                Unit = item.Unit.Trim().ToUpperInvariant(),
                item.Value,
                item.MeasuredAt
            };
            if (duplicateGroups.TryGetValue(duplicateKey, out var groupIds))
            {
                codes.Add(MeasurementIntegrityFindingCode.ExactDuplicateMeasurement);
                duplicateIds = groupIds.Where(id => id != item.Id).ToArray();
                exactDuplicateCount++;
            }

            if (codes.Count == 0)
                continue;

            measurementsWithFindings++;
            if (findings.Count < MaximumReturnedFindings)
            {
                findings.Add(new MeasurementIntegrityFinding(
                    item.Id,
                    item.Type,
                    item.Unit,
                    item.Value,
                    AsUtc(item.MeasuredAt),
                    AsUtc(item.CreatedAt),
                    item.DeviceId,
                    codes,
                    duplicateIds));
            }
        }

        return new MeasurementIntegrityReport(
            items.Length,
            measurementsWithFindings,
            missingDeviceCount,
            unknownDeviceCount,
            inactiveDeviceCount,
            futureTimestampCount,
            delayedIngestionCount,
            exactDuplicateCount,
            measurementsWithFindings > findings.Count,
            findings);
    }

    private static DateTime AsUtc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
}

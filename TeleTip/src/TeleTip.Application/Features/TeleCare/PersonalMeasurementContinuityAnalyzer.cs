using System.Text.Json.Serialization;
using MyProject.Domain.Entities;

namespace MyProject.Application.Features.TeleCare;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum MeasurementContinuityStatus
{
    InsufficientHistory,
    NoLargeGapsObserved,
    PossibleDataGaps
}

public sealed record MeasurementGap(DateTime FromUtc, DateTime ToUtc, double DurationHours);

public sealed record DailyMeasurementCount(DateOnly DateUtc, int Count);

public sealed record MeasurementContinuityMetric(
    MeasurementType MeasurementType,
    string Unit,
    Guid? DeviceId,
    bool DeviceSourceUnspecified,
    int MeasurementCount,
    DateTime? FirstMeasurementUtc,
    DateTime? LastMeasurementUtc,
    double? TypicalIntervalHours,
    double? LongestObservedGapHours,
    double? PossibleGapThresholdHours,
    int PossibleGapCount,
    bool GapDetailsTruncated,
    MeasurementContinuityStatus Status,
    IReadOnlyList<MeasurementGap> PossibleGaps,
    IReadOnlyList<DailyMeasurementCount> DailyCounts);

public static class PersonalMeasurementContinuityAnalyzer
{
    private const int MinimumIntervalsForCadence = 4;
    private const int MaximumGapDetailsPerSeries = 100;
    private const double GapMultiplier = 3;
    private static readonly TimeSpan MinimumGapThreshold = TimeSpan.FromHours(6);

    public static IReadOnlyList<MeasurementContinuityMetric> Analyze(
        IEnumerable<HealthMeasurement> measurements,
        DateTime windowStartUtc,
        DateTime windowEndUtc)
    {
        ArgumentNullException.ThrowIfNull(measurements);
        if (windowEndUtc <= windowStartUtc)
            throw new ArgumentOutOfRangeException(nameof(windowEndUtc), "Window end must be after its start.");

        return measurements
            .Where(item => item.MeasuredAt >= windowStartUtc && item.MeasuredAt <= windowEndUtc)
            .GroupBy(item => new
            {
                item.Type,
                Unit = item.Unit.Trim().ToUpperInvariant(),
                item.DeviceId
            })
            .Select(group => AnalyzeSeries(group.OrderBy(item => item.MeasuredAt).ThenBy(item => item.CreatedAt).ToArray()))
            .OrderBy(item => item.MeasurementType)
            .ThenBy(item => item.Unit, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.DeviceId)
            .ToArray();
    }

    private static MeasurementContinuityMetric AnalyzeSeries(IReadOnlyList<HealthMeasurement> ordered)
    {
        var intervals = ordered.Zip(ordered.Skip(1), (previous, current) => current.MeasuredAt - previous.MeasuredAt)
            .Where(interval => interval > TimeSpan.Zero)
            .OrderBy(interval => interval.Ticks)
            .ToArray();
        var enoughHistory = intervals.Length >= MinimumIntervalsForCadence;
        var typicalInterval = enoughHistory ? Median(intervals) : (TimeSpan?)null;
        var threshold = typicalInterval is null
            ? (TimeSpan?)null
            : TimeSpan.FromTicks(Math.Max(
                MinimumGapThreshold.Ticks,
                checked((long)Math.Ceiling(typicalInterval.Value.Ticks * GapMultiplier))));

        var gaps = new List<MeasurementGap>();
        var possibleGapCount = 0;
        var longestGap = intervals.Length > 0 ? intervals[^1] : TimeSpan.Zero;
        if (threshold is not null)
        {
            for (var index = 1; index < ordered.Count; index++)
            {
                var interval = ordered[index].MeasuredAt - ordered[index - 1].MeasuredAt;
                if (interval <= threshold.Value)
                    continue;

                possibleGapCount++;
                if (gaps.Count < MaximumGapDetailsPerSeries)
                {
                    gaps.Add(new MeasurementGap(
                        AsUtc(ordered[index - 1].MeasuredAt),
                        AsUtc(ordered[index].MeasuredAt),
                        Math.Round(interval.TotalHours, 2)));
                }
            }
        }

        var dailyCounts = ordered
            .GroupBy(item => DateOnly.FromDateTime(AsUtc(item.MeasuredAt)))
            .Select(group => new DailyMeasurementCount(group.Key, group.Count()))
            .OrderBy(item => item.DateUtc)
            .ToArray();

        return new MeasurementContinuityMetric(
            ordered[0].Type,
            ordered[0].Unit,
            ordered[0].DeviceId,
            ordered[0].DeviceId is null,
            ordered.Count,
            AsUtc(ordered[0].MeasuredAt),
            AsUtc(ordered[^1].MeasuredAt),
            typicalInterval is null ? null : Math.Round(typicalInterval.Value.TotalHours, 2),
            intervals.Length == 0 ? null : Math.Round(longestGap.TotalHours, 2),
            threshold is null ? null : Math.Round(threshold.Value.TotalHours, 2),
            possibleGapCount,
            possibleGapCount > gaps.Count,
            threshold is null
                ? MeasurementContinuityStatus.InsufficientHistory
                : possibleGapCount > 0
                    ? MeasurementContinuityStatus.PossibleDataGaps
                    : MeasurementContinuityStatus.NoLargeGapsObserved,
            gaps,
            dailyCounts);
    }

    private static TimeSpan Median(IReadOnlyList<TimeSpan> orderedIntervals)
    {
        var middle = orderedIntervals.Count / 2;
        return orderedIntervals.Count % 2 == 0
            ? TimeSpan.FromTicks(orderedIntervals[middle - 1].Ticks +
                (orderedIntervals[middle].Ticks - orderedIntervals[middle - 1].Ticks) / 2)
            : orderedIntervals[middle];
    }

    private static DateTime AsUtc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
}

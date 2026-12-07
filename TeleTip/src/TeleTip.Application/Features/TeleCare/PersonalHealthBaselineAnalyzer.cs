using System.Text.Json.Serialization;
using MyProject.Domain.Entities;

namespace MyProject.Application.Features.TeleCare;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PersonalBaselineStatus
{
    InsufficientHistory,
    WithinPersonalBaseline,
    NotableDeviation,
    BaselineHasNoVariation
}

public sealed record PersonalBaselineMetric(
    MeasurementType MeasurementType,
    string Unit,
    decimal LatestValue,
    DateTime LatestMeasuredAtUtc,
    int BaselineSampleCount,
    DateTime? BaselineFromUtc,
    DateTime? BaselineToUtc,
    decimal? BaselineMedian,
    decimal? MedianAbsoluteDeviation,
    double? RobustZScore,
    PersonalBaselineStatus Status);

public static class PersonalHealthBaselineAnalyzer
{
    private const int MinimumBaselineSamples = 5;
    private const decimal RobustDeviationThreshold = 3.5m;

    public static IReadOnlyList<PersonalBaselineMetric> Analyze(
        IEnumerable<HealthMeasurement> measurements,
        DateTime asOfUtc,
        int windowDays)
    {
        ArgumentNullException.ThrowIfNull(measurements);
        if (windowDays is < 7 or > 90)
            throw new ArgumentOutOfRangeException(nameof(windowDays), "Window must be between 7 and 90 days.");

        var windowStartUtc = asOfUtc.AddDays(-windowDays);
        return measurements
            .Where(item => item.MeasuredAt >= windowStartUtc && item.MeasuredAt <= asOfUtc)
            .GroupBy(item => new { item.Type, Unit = item.Unit.Trim().ToUpperInvariant() })
            .Select(group => AnalyzeGroup(group.OrderBy(item => item.MeasuredAt).ThenBy(item => item.CreatedAt).ToArray()))
            .OrderBy(item => item.MeasurementType)
            .ThenBy(item => item.Unit, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    private static PersonalBaselineMetric AnalyzeGroup(IReadOnlyList<HealthMeasurement> ordered)
    {
        var latest = ordered[^1];
        var baseline = ordered.Take(ordered.Count - 1).ToArray();
        if (baseline.Length < MinimumBaselineSamples)
        {
            return new PersonalBaselineMetric(
                latest.Type, latest.Unit, latest.Value, AsUtc(latest.MeasuredAt), baseline.Length,
                baseline.FirstOrDefault() is { } first ? AsUtc(first.MeasuredAt) : null,
                baseline.LastOrDefault() is { } last ? AsUtc(last.MeasuredAt) : null,
                null, null, null, PersonalBaselineStatus.InsufficientHistory);
        }

        var median = Median(baseline.Select(item => item.Value));
        var medianAbsoluteDeviation = Median(baseline.Select(item => Math.Abs(item.Value - median)));
        if (medianAbsoluteDeviation == 0)
        {
            return new PersonalBaselineMetric(
                latest.Type, latest.Unit, latest.Value, AsUtc(latest.MeasuredAt), baseline.Length,
                AsUtc(baseline[0].MeasuredAt), AsUtc(baseline[^1].MeasuredAt), median, medianAbsoluteDeviation,
                null, PersonalBaselineStatus.BaselineHasNoVariation);
        }

        var robustZScore = 0.6745d * (double)(latest.Value - median) / (double)medianAbsoluteDeviation;
        var status = Math.Abs(robustZScore) >= (double)RobustDeviationThreshold
            ? PersonalBaselineStatus.NotableDeviation
            : PersonalBaselineStatus.WithinPersonalBaseline;

        return new PersonalBaselineMetric(
            latest.Type, latest.Unit, latest.Value, AsUtc(latest.MeasuredAt), baseline.Length,
            AsUtc(baseline[0].MeasuredAt), AsUtc(baseline[^1].MeasuredAt), median, medianAbsoluteDeviation,
            Math.Round(robustZScore, 2), status);
    }

    private static DateTime AsUtc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);

    private static decimal Median(IEnumerable<decimal> values)
    {
        var ordered = values.Order().ToArray();
        var middle = ordered.Length / 2;
        return ordered.Length % 2 == 0
            ? ordered[middle - 1] + (ordered[middle] - ordered[middle - 1]) / 2m
            : ordered[middle];
    }
}

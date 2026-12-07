using System.Text.Json.Serialization;
using MyProject.Domain.Entities;

namespace MyProject.Application.Features.TeleCare;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum DeviceAgreementStatus
{
    NoCrossDeviceComparisons,
    ComparableReadingsFound
}

public sealed record DeviceMeasurementPair(
    Guid FirstDeviceId,
    Guid SecondDeviceId,
    DateTime FirstMeasuredAtUtc,
    DateTime SecondMeasuredAtUtc,
    decimal FirstValue,
    decimal SecondValue,
    decimal AbsoluteDifference,
    decimal? RelativeDifferencePercent);

public sealed record DeviceMeasurementAgreementMetric(
    MeasurementType MeasurementType,
    string Unit,
    int ComparedPairCount,
    int DistinctDevicePairCount,
    decimal? MedianAbsoluteDifference,
    decimal? MaximumAbsoluteDifference,
    decimal? MedianRelativeDifferencePercent,
    DeviceAgreementStatus Status,
    IReadOnlyList<DeviceMeasurementPair> LargestObservedDifferences);

public sealed record DeviceMeasurementAgreementResult(
    int MatchWindowMinutes,
    int MeasurementCount,
    int MeasurementsWithoutDeviceId,
    int ComparedPairCount,
    int CandidatePairsScanned,
    bool AnalysisTruncated,
    IReadOnlyList<DeviceMeasurementAgreementMetric> Metrics);

public static class DeviceMeasurementAgreementAnalyzer
{
    private const int MaximumCandidatePairs = 50_000;
    private const int MaximumReportedDifferencesPerMetric = 100;

    public static DeviceMeasurementAgreementResult Analyze(
        IEnumerable<HealthMeasurement> measurements,
        int matchWindowMinutes)
    {
        ArgumentNullException.ThrowIfNull(measurements);
        if (matchWindowMinutes is < 1 or > 60)
            throw new ArgumentOutOfRangeException(nameof(matchWindowMinutes), "Match window must be between 1 and 60 minutes.");

        var items = measurements.OrderBy(item => item.MeasuredAt).ThenBy(item => item.CreatedAt).ToArray();
        var comparisonsByMetric = new Dictionary<(MeasurementType Type, string Unit), List<DeviceMeasurementPair>>();
        var candidatePairsScanned = 0;
        var truncated = false;
        var matchWindow = TimeSpan.FromMinutes(matchWindowMinutes);

        foreach (var group in items
            .Where(item => item.DeviceId is not null)
            .GroupBy(item => new { item.Type, Unit = item.Unit.Trim().ToUpperInvariant() }))
        {
            var ordered = group.OrderBy(item => item.MeasuredAt).ThenBy(item => item.CreatedAt).ToArray();
            for (var leftIndex = 0; leftIndex < ordered.Length && !truncated; leftIndex++)
            {
                for (var rightIndex = leftIndex + 1; rightIndex < ordered.Length; rightIndex++)
                {
                    var first = ordered[leftIndex];
                    var second = ordered[rightIndex];
                    var elapsed = second.MeasuredAt - first.MeasuredAt;
                    if (elapsed > matchWindow)
                        break;
                    if (candidatePairsScanned == MaximumCandidatePairs)
                    {
                        truncated = true;
                        break;
                    }
                    candidatePairsScanned++;
                    if (first.DeviceId == second.DeviceId)
                        continue;

                    var firstValue = first.Value;
                    var secondValue = second.Value;
                    var meanMagnitude = (Math.Abs(firstValue) + Math.Abs(secondValue)) / 2m;
                    var difference = Math.Abs(firstValue - secondValue);
                    var pair = new DeviceMeasurementPair(
                        first.DeviceId!.Value,
                        second.DeviceId!.Value,
                        AsUtc(first.MeasuredAt),
                        AsUtc(second.MeasuredAt),
                        firstValue,
                        secondValue,
                        difference,
                        meanMagnitude == 0 ? null : decimal.Round(difference / meanMagnitude * 100m, 2));

                    var key = (first.Type, first.Unit.Trim().ToUpperInvariant());
                    if (!comparisonsByMetric.TryGetValue(key, out var comparisons))
                    {
                        comparisons = [];
                        comparisonsByMetric.Add(key, comparisons);
                    }
                    comparisons.Add(pair);
                }
            }
            if (truncated)
                break;
        }

        var metrics = comparisonsByMetric
            .OrderBy(entry => entry.Key.Type)
            .ThenBy(entry => entry.Key.Unit, StringComparer.OrdinalIgnoreCase)
            .Select(entry => CreateMetric(entry.Key.Type, entry.Key.Unit, entry.Value))
            .ToArray();

        return new DeviceMeasurementAgreementResult(
            matchWindowMinutes,
            items.Length,
            items.Count(item => item.DeviceId is null),
            comparisonsByMetric.Values.Sum(comparisons => comparisons.Count),
            candidatePairsScanned,
            truncated,
            metrics);
    }

    private static DeviceMeasurementAgreementMetric CreateMetric(
        MeasurementType type,
        string unit,
        IReadOnlyList<DeviceMeasurementPair> comparisons)
    {
        var absoluteDifferences = comparisons.Select(item => item.AbsoluteDifference).Order().ToArray();
        var relativeDifferences = comparisons.Where(item => item.RelativeDifferencePercent.HasValue)
            .Select(item => item.RelativeDifferencePercent!.Value).Order().ToArray();
        var devicePairCount = comparisons
            .Select(item => item.FirstDeviceId.CompareTo(item.SecondDeviceId) <= 0
                ? (item.FirstDeviceId, item.SecondDeviceId)
                : (item.SecondDeviceId, item.FirstDeviceId))
            .Distinct()
            .Count();
        var largestDifferences = comparisons
            .OrderByDescending(item => item.AbsoluteDifference)
            .ThenBy(item => item.FirstMeasuredAtUtc)
            .Take(MaximumReportedDifferencesPerMetric)
            .ToArray();

        return new DeviceMeasurementAgreementMetric(
            type,
            unit,
            comparisons.Count,
            devicePairCount,
            Median(absoluteDifferences),
            absoluteDifferences[^1],
            relativeDifferences.Length == 0 ? null : Median(relativeDifferences),
            DeviceAgreementStatus.ComparableReadingsFound,
            largestDifferences);
    }

    private static decimal Median(IReadOnlyList<decimal> ordered)
    {
        var middle = ordered.Count / 2;
        return ordered.Count % 2 == 0
            ? ordered[middle - 1] + (ordered[middle] - ordered[middle - 1]) / 2m
            : ordered[middle];
    }

    private static DateTime AsUtc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
}

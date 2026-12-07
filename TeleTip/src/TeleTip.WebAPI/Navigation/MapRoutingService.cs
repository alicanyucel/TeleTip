using System.Globalization;
using System.Net;
using System.Text.Json;

namespace MyProject.WebAPI.Navigation;

public interface IMapRoutingService
{
    Task<DrivingRoute?> GetDrivingRouteAsync(
        double originLatitude,
        double originLongitude,
        double destinationLatitude,
        double destinationLongitude,
        CancellationToken cancellationToken,
        RouteInstructionLanguage language = RouteInstructionLanguage.Turkish);

    Task<IReadOnlyList<DrivingRoute>> GetDrivingRoutesAsync(
        double originLatitude,
        double originLongitude,
        double destinationLatitude,
        double destinationLongitude,
        CancellationToken cancellationToken,
        RouteInstructionLanguage language = RouteInstructionLanguage.Turkish);
}

public sealed record DrivingRoute(
    double DistanceMeters,
    double DurationSeconds,
    IReadOnlyList<double[]> Coordinates,
    IReadOnlyList<DrivingRouteStep> Steps);

public sealed record DrivingRouteStep(
    string Instruction,
    string RoadName,
    double DistanceMeters,
    double DurationSeconds,
    double Longitude,
    double Latitude);

public enum RouteInstructionLanguage
{
    Turkish,
    English
}

public sealed class MapRoutingException(string message, Exception? innerException = null)
    : Exception(message, innerException);

public sealed class OsrmMapRoutingService(HttpClient httpClient) : IMapRoutingService
{
    public async Task<DrivingRoute?> GetDrivingRouteAsync(
        double originLatitude,
        double originLongitude,
        double destinationLatitude,
        double destinationLongitude,
        CancellationToken cancellationToken,
        RouteInstructionLanguage language = RouteInstructionLanguage.Turkish)
    {
        var routes = await GetDrivingRoutesAsync(
            originLatitude,
            originLongitude,
            destinationLatitude,
            destinationLongitude,
            cancellationToken,
            language);
        return routes.FirstOrDefault();
    }

    public async Task<IReadOnlyList<DrivingRoute>> GetDrivingRoutesAsync(
        double originLatitude,
        double originLongitude,
        double destinationLatitude,
        double destinationLongitude,
        CancellationToken cancellationToken,
        RouteInstructionLanguage language = RouteInstructionLanguage.Turkish)
    {
        if (!Enum.IsDefined(language))
            throw new ArgumentOutOfRangeException(nameof(language));

        ValidateCoordinate(originLatitude, originLongitude, nameof(originLatitude));
        ValidateCoordinate(destinationLatitude, destinationLongitude, nameof(destinationLatitude));

        var path = string.Create(
            CultureInfo.InvariantCulture,
            $"route/v1/driving/{originLongitude},{originLatitude};{destinationLongitude},{destinationLatitude}?alternatives=3&overview=full&geometries=geojson&steps=true");

        HttpResponseMessage response;
        try
        {
            response = await httpClient.GetAsync(path, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        }
        catch (HttpRequestException exception)
        {
            throw new MapRoutingException("Harita yönlendirme servisine ulaşılamadı.", exception);
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            throw new MapRoutingException("Harita yönlendirme servisi zaman aşımına uğradı.", exception);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.NotFound)
                return [];

            try
            {
                await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
                var root = document.RootElement;
                if (!root.TryGetProperty("code", out var codeElement))
                    throw new JsonException("Routing response is missing its status code.");

                var code = codeElement.GetString();
                if (string.Equals(code, "NoRoute", StringComparison.Ordinal))
                    return [];
                if (!response.IsSuccessStatusCode)
                    throw new MapRoutingException($"Harita yönlendirme servisi HTTP {(int)response.StatusCode} hatası döndürdü.");
                if (!string.Equals(code, "Ok", StringComparison.Ordinal))
                    throw new MapRoutingException("Harita yönlendirme servisi rota oluşturamadı.");

                if (!root.TryGetProperty("routes", out var routeElements) || routeElements.ValueKind != JsonValueKind.Array || routeElements.GetArrayLength() == 0)
                    throw new JsonException("Routing response has no routes.");

                var routes = new List<DrivingRoute>(routeElements.GetArrayLength());
                foreach (var routeElement in routeElements.EnumerateArray())
                {
                    var distanceMeters = routeElement.GetProperty("distance").GetDouble();
                    var durationSeconds = routeElement.GetProperty("duration").GetDouble();
                    var coordinates = routeElement.GetProperty("geometry").GetProperty("coordinates");
                    if (!double.IsFinite(distanceMeters) || distanceMeters < 0 ||
                        !double.IsFinite(durationSeconds) || durationSeconds < 0 || coordinates.GetArrayLength() < 2)
                        throw new JsonException("Routing response contains invalid route data.");

                    var points = new List<double[]>(coordinates.GetArrayLength());
                    foreach (var point in coordinates.EnumerateArray())
                    {
                        if (point.ValueKind != JsonValueKind.Array || point.GetArrayLength() < 2)
                            throw new JsonException("Route geometry contains an invalid coordinate.");

                        var longitude = point[0].GetDouble();
                        var latitude = point[1].GetDouble();
                        ValidateCoordinate(latitude, longitude, "route geometry");
                        points.Add([longitude, latitude]);
                    }

                    routes.Add(new DrivingRoute(distanceMeters, durationSeconds, points, ParseSteps(routeElement, language)));
                }

                return routes
                    .OrderBy(route => route.DurationSeconds)
                    .ThenBy(route => route.DistanceMeters)
                    .Take(3)
                    .ToArray();
            }
            catch (MapRoutingException)
            {
                throw;
            }
            catch (Exception exception) when (exception is JsonException or InvalidOperationException or FormatException or ArgumentOutOfRangeException)
            {
                throw new MapRoutingException("Harita yönlendirme servisinden geçersiz rota verisi alındı.", exception);
            }
        }
    }

    private static IReadOnlyList<DrivingRouteStep> ParseSteps(JsonElement route, RouteInstructionLanguage language)
    {
        if (!route.TryGetProperty("legs", out var legs) || legs.ValueKind != JsonValueKind.Array)
            return [];

        var steps = new List<DrivingRouteStep>();
        foreach (var leg in legs.EnumerateArray())
        {
            if (!leg.TryGetProperty("steps", out var legSteps) || legSteps.ValueKind != JsonValueKind.Array)
                continue;

            foreach (var step in legSteps.EnumerateArray())
            {
                var maneuver = step.GetProperty("maneuver");
                var location = maneuver.GetProperty("location");
                if (location.ValueKind != JsonValueKind.Array || location.GetArrayLength() < 2)
                    throw new JsonException("Route guidance contains an invalid maneuver location.");

                var longitude = location[0].GetDouble();
                var latitude = location[1].GetDouble();
                ValidateCoordinate(latitude, longitude, "route guidance");
                var type = maneuver.GetProperty("type").GetString() ?? "continue";
                var modifier = maneuver.TryGetProperty("modifier", out var modifierElement)
                    ? modifierElement.GetString()
                    : null;
                var roadName = step.TryGetProperty("name", out var nameElement)
                    ? nameElement.GetString() ?? string.Empty
                    : string.Empty;
                var distanceMeters = step.GetProperty("distance").GetDouble();
                var durationSeconds = step.GetProperty("duration").GetDouble();
                if (!double.IsFinite(distanceMeters) || distanceMeters < 0 ||
                    !double.IsFinite(durationSeconds) || durationSeconds < 0)
                    throw new JsonException("Route guidance contains invalid distance or duration.");

                steps.Add(new DrivingRouteStep(
                    CreateInstruction(type, modifier, roadName, language),
                    roadName,
                    distanceMeters,
                    durationSeconds,
                    longitude,
                    latitude));
            }
        }

        return steps;
    }

    private static string CreateInstruction(
        string type,
        string? modifier,
        string roadName,
        RouteInstructionLanguage language)
    {
        var instruction = language == RouteInstructionLanguage.English
            ? CreateEnglishInstruction(type, modifier)
            : CreateTurkishInstruction(type, modifier);

        return string.IsNullOrWhiteSpace(roadName) ? instruction : $"{instruction}: {roadName}";
    }

    private static string CreateTurkishInstruction(string type, string? modifier)
    {
        var direction = modifier?.ToLowerInvariant() switch
        {
            "uturn" => "U dönüşü yapın",
            "sharp right" => "Keskin sağa dönün",
            "right" => "Sağa dönün",
            "slight right" => "Hafif sağa dönün",
            "sharp left" => "Keskin sola dönün",
            "left" => "Sola dönün",
            "slight left" => "Hafif sola dönün",
            "straight" => "Düz devam edin",
            _ => null
        };

        return type.ToLowerInvariant() switch
        {
            "depart" => "Harekete başlayın",
            "arrive" => "Varış noktasına ulaştınız",
            "turn" or "end of road" or "fork" => direction ?? "Yol ayrımında devam edin",
            "merge" => "Trafiğe katılın",
            "on ramp" => "Bağlantı yoluna girin",
            "off ramp" => "Bağlantı yolundan çıkın",
            "roundabout" or "rotary" => "Döner kavşağa girin",
            "exit roundabout" => "Döner kavşaktan çıkın",
            "new name" or "continue" => "Yol boyunca devam edin",
            _ => "Yol boyunca devam edin"
        };
    }

    private static string CreateEnglishInstruction(string type, string? modifier)
    {
        var direction = modifier?.ToLowerInvariant() switch
        {
            "uturn" => "Make a U-turn",
            "sharp right" => "Make a sharp right",
            "right" => "Turn right",
            "slight right" => "Bear right",
            "sharp left" => "Make a sharp left",
            "left" => "Turn left",
            "slight left" => "Bear left",
            "straight" => "Continue straight",
            _ => null
        };

        return type.ToLowerInvariant() switch
        {
            "depart" => "Start driving",
            "arrive" => "You have arrived at your destination",
            "turn" or "end of road" or "fork" => direction ?? "Continue through the junction",
            "merge" => "Merge with traffic",
            "on ramp" => "Take the ramp",
            "off ramp" => "Take the exit ramp",
            "roundabout" or "rotary" => "Enter the roundabout",
            "exit roundabout" => "Exit the roundabout",
            "new name" or "continue" => "Continue along the road",
            _ => "Continue along the road"
        };
    }

    private static void ValidateCoordinate(double latitude, double longitude, string parameterName)
    {
        if (!double.IsFinite(latitude) || latitude is < -90 or > 90)
            throw new ArgumentOutOfRangeException(parameterName, "Latitude must be between -90 and 90.");
        if (!double.IsFinite(longitude) || longitude is < -180 or > 180)
            throw new ArgumentOutOfRangeException(parameterName, "Longitude must be between -180 and 180.");
    }
}

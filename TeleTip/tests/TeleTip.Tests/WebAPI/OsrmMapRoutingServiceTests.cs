using System.Net;
using System.Text;
using FluentAssertions;
using MyProject.WebAPI.Navigation;

namespace MyProject.Tests.WebAPI;

public sealed class OsrmMapRoutingServiceTests
{
    [Fact]
    public async Task GetDrivingRouteAsync_ReturnsRoadDistanceDurationAndGeoJsonCoordinates()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(
                """{"code":"Ok","routes":[{"distance":12345.6,"duration":987.4,"geometry":{"coordinates":[[29.0,41.0],[29.1,41.1]],"type":"LineString"}}]}""",
                Encoding.UTF8,
                "application/json")
        });
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var route = await service.GetDrivingRouteAsync(41.0, 29.0, 41.1, 29.1, CancellationToken.None);

        route.Should().NotBeNull();
        route!.DistanceMeters.Should().Be(12345.6);
        route.DurationSeconds.Should().Be(987.4);
        route.Coordinates.Should().BeEquivalentTo(new[] { new[] { 29.0, 41.0 }, new[] { 29.1, 41.1 } });
        handler.LastRequestUri!.PathAndQuery.Should().Contain("29,41;29.1,41.1");
        handler.LastRequestUri.PathAndQuery.Should().Contain("geometries=geojson");
    }

    [Fact]
    public async Task GetDrivingRoutesAsync_ParsesTurkishTurnByTurnGuidance()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(
                """{"code":"Ok","routes":[{"distance":1000,"duration":120,"geometry":{"coordinates":[[29.0,41.0],[29.1,41.1]],"type":"LineString"},"legs":[{"steps":[{"distance":250,"duration":40,"name":"Atatürk Caddesi","maneuver":{"type":"turn","modifier":"right","location":[29.01,41.01]}}]}]}]}""",
                Encoding.UTF8,
                "application/json")
        });
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var routes = await service.GetDrivingRoutesAsync(41.0, 29.0, 41.1, 29.1, CancellationToken.None);

        routes.Should().ContainSingle();
        routes[0].Steps.Should().ContainSingle();
        routes[0].Steps[0].Instruction.Should().Be("Sağa dönün: Atatürk Caddesi");
        routes[0].Steps[0].Latitude.Should().Be(41.01);
        handler.LastRequestUri!.PathAndQuery.Should().Contain("steps=true");
    }

    [Fact]
    public async Task GetDrivingRoutesAsync_ParsesEnglishTurnByTurnGuidance()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(
                """{"code":"Ok","routes":[{"distance":1000,"duration":120,"geometry":{"coordinates":[[29.0,41.0],[29.1,41.1]],"type":"LineString"},"legs":[{"steps":[{"distance":250,"duration":40,"name":"Main Street","maneuver":{"type":"turn","modifier":"right","location":[29.01,41.01]}}]}]}]}""",
                Encoding.UTF8,
                "application/json")
        });
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var routes = await service.GetDrivingRoutesAsync(
            41.0, 29.0, 41.1, 29.1, CancellationToken.None, RouteInstructionLanguage.English);

        routes.Should().ContainSingle();
        routes[0].Steps[0].Instruction.Should().Be("Turn right: Main Street");
    }

    [Fact]
    public async Task GetDrivingRoutesAsync_ReturnsProviderAlternativesOrderedByEta()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(
                """{"code":"Ok","routes":[{"distance":15000,"duration":600,"geometry":{"coordinates":[[29.0,41.0],[29.1,41.1]],"type":"LineString"}},{"distance":12000,"duration":500,"geometry":{"coordinates":[[29.0,41.0],[29.2,41.2]],"type":"LineString"}}]}""",
                Encoding.UTF8,
                "application/json")
        });
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var routes = await service.GetDrivingRoutesAsync(41.0, 29.0, 41.1, 29.1, CancellationToken.None);

        routes.Should().HaveCount(2);
        routes[0].DurationSeconds.Should().Be(500);
        routes[1].DurationSeconds.Should().Be(600);
        handler.LastRequestUri!.PathAndQuery.Should().Contain("alternatives=3");
    }

    [Fact]
    public async Task GetDrivingRouteAsync_WhenProviderReportsNoRoute_ReturnsNull()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.BadRequest)
        {
            Content = new StringContent("""{"code":"NoRoute","message":"No route found"}""", Encoding.UTF8, "application/json")
        });
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var route = await service.GetDrivingRouteAsync(41.0, 29.0, 41.1, 29.1, CancellationToken.None);

        route.Should().BeNull();
    }

    [Fact]
    public async Task GetDrivingRouteAsync_WhenProviderFails_ThrowsRoutingException()
    {
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        using var client = CreateClient(handler);
        var service = new OsrmMapRoutingService(client);

        var act = () => service.GetDrivingRouteAsync(41.0, 29.0, 41.1, 29.1, CancellationToken.None);

        await act.Should().ThrowAsync<MapRoutingException>();
    }

    private static HttpClient CreateClient(HttpMessageHandler handler) => new(handler)
    {
        BaseAddress = new Uri("https://routing.test/")
    };

    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responseFactory)
        : HttpMessageHandler
    {
        public Uri? LastRequestUri { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastRequestUri = request.RequestUri;
            return Task.FromResult(responseFactory(request));
        }
    }
}

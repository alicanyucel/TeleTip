using Microsoft.AspNetCore.Routing;

namespace MyProject.WebAPI.Controllers;

/// <summary>Uygulamada eşlenen HTTP uç noktalarının toplam sayısını döndürür.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/endpoints")]
public sealed class EndpointCountController(EndpointDataSource endpointDataSource) : ControllerBase
{
    /// <summary>Eşlenen HTTP uç noktalarının sayısını döndürür.</summary>
    [HttpGet("count")]
    public IActionResult GetCount()
    {
        var totalEndpoints = endpointDataSource.Endpoints
            .OfType<RouteEndpoint>()
            .Count(endpoint => endpoint.RoutePattern.RawText is not null);

        return Ok(new { totalEndpoints });
    }
}

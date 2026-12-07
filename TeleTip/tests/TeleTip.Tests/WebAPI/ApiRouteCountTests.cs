using System.Reflection;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using MyProject.WebAPI.Controllers;

namespace MyProject.Tests.WebAPI;

public sealed class ApiRouteCountTests
{
    [Fact]
    public void ApiControllers_ExposeAtLeast300ExplicitHttpActions()
    {
        var routeCount = typeof(EndpointCountController).Assembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type))
            .SelectMany(type => type.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly))
            .Sum(method => method.GetCustomAttributes<HttpMethodAttribute>(inherit: true).Count());

        routeCount.Should().BeGreaterThanOrEqualTo(300);
    }
}

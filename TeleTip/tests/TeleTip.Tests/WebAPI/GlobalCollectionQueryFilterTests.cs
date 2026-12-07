using System.Globalization;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using MyProject.WebAPI.Filters;

namespace MyProject.Tests.WebAPI;

public sealed class GlobalCollectionQueryFilterTests
{
    [Fact]
    public async Task OnResultExecutionAsync_FiltersAndPagesCollections_AndAddsPagingHeaders()
    {
        var context = CreateContext("?search=ara&page=2&pageSize=1");
        var rows = new[] { new Row("Marmara"), new Row("Ankara"), new Row("Ardahan") };
        var resultContext = CreateResultContext(context, new OkObjectResult(rows));

        await ExecuteFilter(resultContext);

        var result = resultContext.Result.Should().BeAssignableTo<ObjectResult>().Subject;
        result.Value.Should().BeAssignableTo<IEnumerable<Row>>().Which.Should().ContainSingle()
            .Which.Name.Should().Be("Ankara");
        context.Response.Headers["X-Total-Count"].ToString().Should().Be("2");
        context.Response.Headers["X-Page"].ToString().Should().Be("2");
        context.Response.Headers["X-Page-Size"].ToString().Should().Be("1");
    }

    [Fact]
    public async Task OnResultExecutionAsync_RejectsInvalidPageSize()
    {
        var context = CreateContext("?pageSize=101");
        var resultContext = CreateResultContext(context, new OkObjectResult(new[] { new Row("Marmara") }));
        var originalCulture = CultureInfo.CurrentUICulture;
        try
        {
            CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("en-US");
            await ExecuteFilter(resultContext);

            var result = resultContext.Result.Should().BeOfType<BadRequestObjectResult>().Subject;
            result.Value.Should().BeOfType<ProblemDetails>().Which.Title.Should().Be("Invalid collection query");
        }
        finally
        {
            CultureInfo.CurrentUICulture = originalCulture;
        }
    }

    private static DefaultHttpContext CreateContext(string query)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = HttpMethods.Get;
        context.Request.QueryString = new QueryString(query);
        return context;
    }

    private static ResultExecutingContext CreateResultContext(HttpContext context, IActionResult result)
    {
        var actionContext = new ActionContext(context, new RouteData(), new ActionDescriptor());
        return new ResultExecutingContext(actionContext, [], result, new object());
    }

    private static async Task ExecuteFilter(ResultExecutingContext context)
    {
        await new GlobalCollectionQueryFilter().OnResultExecutionAsync(context, () =>
            Task.FromResult(new ResultExecutedContext(context, context.Filters, context.Result, new object())));
    }

    private sealed record Row(string Name);
}

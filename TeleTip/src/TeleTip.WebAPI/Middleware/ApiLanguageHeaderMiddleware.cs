using System.Globalization;

namespace MyProject.WebAPI.Middleware;

public sealed class ApiLanguageHeaderMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        var language = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers["Content-Language"] = language;
            var vary = context.Response.Headers["Vary"].ToString();
            if (!vary.Split(',', StringSplitOptions.TrimEntries).Contains("*", StringComparer.Ordinal) &&
                !vary.Split(',', StringSplitOptions.TrimEntries).Contains("Accept-Language", StringComparer.OrdinalIgnoreCase))
            {
                context.Response.Headers.Append("Vary", "Accept-Language");
            }

            return Task.CompletedTask;
        });

        return next(context);
    }
}

using System.Globalization;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace MyProject.WebAPI.Middleware
{
    public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
        : IExceptionHandler
    {
        public async ValueTask<bool> TryHandleAsync(
            HttpContext httpContext,
            Exception exception,
            CancellationToken cancellationToken)
        {
            logger.LogError(exception, "Unhandled exception: {Message}", exception.Message);

            var isEnglish = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "en";
            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = isEnglish ? "Internal Server Error" : "Sunucu hatası",
                Detail = isEnglish ? "An unexpected error occurred." : "Beklenmeyen bir hata oluştu.",
                Instance = httpContext.Request.Path
            };
            problem.Extensions["language"] = isEnglish ? "en" : "tr";

            httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
            await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);

            return true;
        }
    }
}

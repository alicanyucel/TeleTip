using Microsoft.AspNetCore.RateLimiting;
using MyProject.WebAPI.Services;

namespace MyProject.WebAPI.Controllers;

/// <summary>Provides general conversation through a local language model.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/support-chat")]
[EnableRateLimiting("support-chat")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class SupportChatController(ISupportChatService chat, ILogger<SupportChatController> logger) : ControllerBase
{
    /// <summary>Returns a reply to the current conversation.</summary>
    [HttpPost("reply")]
    [RequestSizeLimit(16000)]
    [ProducesResponseType(typeof(SupportChatResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Reply([FromBody] SupportChatRequest? request, CancellationToken cancellationToken)
    {
        if (request?.Messages is null || request.Messages.Count is < 1 or > 10 ||
            request.Language is not ("tr" or "en") ||
            request.Messages.Any(message => message is null || message.Role is not ("user" or "assistant") ||
                string.IsNullOrWhiteSpace(message.Content) || message.Content.Length > 1000) ||
            request.Messages[^1].Role != "user")
            return BadRequest(new ProblemDetails { Title = "Sohbet isteği geçersiz." });

        try
        {
            var text = await chat.ReplyAsync(request.Messages, request.Language, cancellationToken);
            return Ok(new SupportChatResponse(text));
        }
        catch (SupportChatUnavailableException exception)
        {
            logger.LogWarning(exception, "Local support chat is unavailable.");
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new ProblemDetails { Title = "Yerel sohbet servisi kullanılamıyor.", Status = 503 });
        }
    }
}

/// <summary>A short conversation and its selected language.</summary>
public sealed record SupportChatRequest(IReadOnlyList<SupportChatMessage> Messages, string Language);

/// <summary>The assistant's response.</summary>
public sealed record SupportChatResponse(string Text);

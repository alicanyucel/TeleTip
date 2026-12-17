using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;
using MyProject.Infrastructure.Ai;

namespace MyProject.WebAPI.Services;

public interface ISupportChatService
{
    Task<string> ReplyAsync(IReadOnlyList<SupportChatMessage> messages, string language, CancellationToken cancellationToken);
}

public sealed class SupportChatService(HttpClient client, IOptions<OllamaOptions> options) : ISupportChatService
{
    private static readonly SemaphoreSlim Slots = new(2, 2);

    public async Task<string> ReplyAsync(IReadOnlyList<SupportChatMessage> messages, string language, CancellationToken cancellationToken)
    {
        if (client.BaseAddress is null)
            throw new SupportChatUnavailableException();
        if (!await Slots.WaitAsync(0, cancellationToken))
            throw new SupportChatUnavailableException();

        try
        {
            var system = language == "en"
                ? "You are a friendly general-purpose assistant in a telehealth application. Reply briefly in English. Do not diagnose, prescribe, or claim to be a clinician. For emergencies, advise contacting local emergency services. Never claim access to private records."
                : "Sen bir teletıp uygulamasında yardımcı, nazik bir genel sohbet asistanısın. Kısa ve anlaşılır Türkçe yanıt ver. Tanı koyma, tedavi veya ilaç önerme; doktor olduğunu söyleme. Acil durumlarda 112'yi aramalarını söyle. Özel kayıtlara eriştiğini iddia etme.";
            var input = new[] { new { role = "system", content = system } }
                .Concat(messages.Select(message => new { role = message.Role, content = message.Content }))
                .ToArray();
            using var response = await client.PostAsJsonAsync("api/chat", new
            {
                model = options.Value.Model,
                messages = input,
                stream = false,
                think = false,
                options = new { num_predict = 220, num_ctx = 4096 }
            }, cancellationToken);
            if (!response.IsSuccessStatusCode)
                throw new SupportChatUnavailableException();
            var result = await response.Content.ReadFromJsonAsync<OllamaChatResponse>(cancellationToken);
            var content = result?.Message?.Content?.Trim();
            if (string.IsNullOrWhiteSpace(content))
                throw new SupportChatUnavailableException();
            return content.Length > 3000 ? content[..3000] : content;
        }
        catch (HttpRequestException exception)
        {
            throw new SupportChatUnavailableException(exception);
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            throw new SupportChatUnavailableException(exception);
        }
        catch (JsonException exception)
        {
            throw new SupportChatUnavailableException(exception);
        }
        finally
        {
            Slots.Release();
        }
    }

    private sealed record OllamaChatResponse(OllamaChatMessage? Message);
    private sealed record OllamaChatMessage(string? Content);
}

public sealed class SupportChatUnavailableException(Exception? inner = null)
    : Exception("The local support chat service is unavailable.", inner);

/// <summary>A message in the current support conversation.</summary>
public sealed record SupportChatMessage(string Role, string Content);

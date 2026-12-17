using System.Net;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging.Abstractions;
using MyProject.Infrastructure.Ai;
using MyProject.WebAPI.Controllers;
using MyProject.WebAPI.Services;
using NSubstitute;

namespace TeleTip.Tests.WebAPI;

public sealed class SupportChatTests
{
    [Fact]
    public async Task ControllerRejectsInvalidHistory()
    {
        var service = Substitute.For<ISupportChatService>();
        var controller = new SupportChatController(service, NullLogger<SupportChatController>.Instance);
        var request = new SupportChatRequest([new("assistant", "Hello")], "en");

        var result = await controller.Reply(request, CancellationToken.None);

        Assert.IsType<BadRequestObjectResult>(result);
        await service.DidNotReceiveWithAnyArgs().ReplyAsync(default!, default!, default);
    }

    [Fact]
    public async Task ControllerReportsUnavailableModel()
    {
        var service = Substitute.For<ISupportChatService>();
        service.ReplyAsync(Arg.Any<IReadOnlyList<SupportChatMessage>>(), "tr", Arg.Any<CancellationToken>())
            .Returns<Task<string>>(_ => throw new SupportChatUnavailableException());
        var controller = new SupportChatController(service, NullLogger<SupportChatController>.Instance);

        var result = await controller.Reply(new([new("user", "Merhaba")], "tr"), CancellationToken.None);

        Assert.Equal(503, Assert.IsType<ObjectResult>(result).StatusCode);
    }

    [Fact]
    public async Task ServiceSendsBoundedConversationToOllamaAndReturnsReply()
    {
        var handler = new StubHandler();
        using var client = new HttpClient(handler) { BaseAddress = new Uri("http://127.0.0.1:11435/") };
        var service = new SupportChatService(client, Options.Create(new OllamaOptions { Model = "local-model" }));

        var result = await service.ReplyAsync([new("user", "Hello")], "en", CancellationToken.None);

        Assert.Equal("Hi!", result);
        Assert.Equal("/api/chat", handler.Path);
        Assert.Contains("\"stream\":false", handler.Body);
        Assert.Contains("\"content\":\"Hello\"", handler.Body);
    }

    private sealed class StubHandler : HttpMessageHandler
    {
        public string? Path { get; private set; }
        public string Body { get; private set; } = "";

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Path = request.RequestUri?.AbsolutePath;
            Body = await request.Content!.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"message\":{\"content\":\"Hi!\"}}", Encoding.UTF8, "application/json")
            };
        }
    }
}

using System.Security.Claims;
using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Controllers;
using MyProject.WebAPI.Hubs;
using NSubstitute;

namespace MyProject.Tests.WebAPI;

public sealed class EmergencyControllerTests
{
    [Fact]
    public async Task AdminWithOwnPatientProfile_CanCreateAndRetrieveIncident()
    {
        await using var db = CreateDatabase();
        var adminId = Guid.NewGuid();
        var patient = Patient.Create("Test", "Admin", new DateOnly(1990, 1, 1), id: adminId).Value;
        patient.SetTenant("tenant-test");
        db.Patients.Add(patient);
        await db.SaveChangesAsync();
        var controller = CreateAdminController(db, adminId);

        var result = await controller.CreateIncident(new(41, 29, null, "Test"), CancellationToken.None);

        var incident = result.Should().BeOfType<CreatedAtActionResult>().Subject.Value
            .Should().BeOfType<EmergencyController.EmergencyIncidentResponse>().Subject;
        incident.PatientId.Should().Be(adminId);
        (await controller.GetIncident(incident.Id, CancellationToken.None)).Should().BeOfType<OkObjectResult>();
        var audit = await db.EmergencyIncidentEvents.SingleAsync();
        audit.ActorRole.Should().Be(EmergencyActorRole.Operator);
        audit.ActorId.Should().Be(adminId);
    }

    [Fact]
    public async Task AdminWithoutOwnPatientProfile_CannotCreateIncident()
    {
        await using var db = CreateDatabase();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.CreateIncident(new(41, 29, null, null), CancellationToken.None);

        result.Should().BeOfType<BadRequestObjectResult>();
        (await db.EmergencyIncidents.CountAsync()).Should().Be(0);
    }

    private static AppDbContext CreateDatabase()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var tenant = Substitute.For<ITenantService>();
        tenant.GetCurrentTenantId().Returns("tenant-test");
        return new AppDbContext(options, Substitute.For<IPublisher>(), tenant);
    }

    private static EmergencyController CreateAdminController(AppDbContext db, Guid id)
    {
        var hub = Substitute.For<IHubContext<EmergencyHub>>();
        var clients = Substitute.For<IHubClients>();
        var client = Substitute.For<IClientProxy>();
        hub.Clients.Returns(clients);
        clients.Group(Arg.Any<string>()).Returns(client);
        client.SendCoreAsync(Arg.Any<string>(), Arg.Any<object?[]>(), Arg.Any<CancellationToken>())
            .Returns(Task.CompletedTask);
        return new EmergencyController(db, hub)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.NameIdentifier, id.ToString()), new Claim(ClaimTypes.Role, "Admin")], "test"))
                }
            }
        };
    }
}

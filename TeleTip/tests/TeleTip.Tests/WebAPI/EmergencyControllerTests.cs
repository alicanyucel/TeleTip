using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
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
    public async Task DeviceLocation_ValidTokenWithoutUserTenant_UpdatesOnlyDeviceTenantIncident()
    {
        await using var db = CreateDatabase(null);
        const string token = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        var ambulance = Ambulance.Create("Test", "GPS-1", 41, 29).Value;
        ambulance.SetTenant("tenant-test");
        ambulance.SetDeviceTokenHash(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))));
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        incident.SetTenant("tenant-test");
        incident.AssignOperator(Guid.NewGuid());
        incident.AssignAmbulance(ambulance.Id);
        var otherTenantIncident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        otherTenantIncident.SetTenant("other-tenant");
        otherTenantIncident.AssignOperator(Guid.NewGuid());
        otherTenantIncident.AssignAmbulance(ambulance.Id);
        db.Ambulances.Add(ambulance);
        db.EmergencyIncidents.AddRange(incident, otherTenantIncident);
        await db.SaveChangesAsync();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.UpdateAmbulanceDeviceLocation(ambulance.Id, new(42, 30, 10), token, CancellationToken.None);

        result.Should().BeOfType<OkObjectResult>();
        ambulance.Latitude.Should().Be(42);
        var snapshot = await db.EmergencyLocationSnapshots.IgnoreQueryFilters()
            .SingleAsync(item => item.Source == EmergencyLocationSource.Ambulance);
        snapshot.TenantId.Should().Be("tenant-test");
        snapshot.IncidentId.Should().Be(incident.Id);
        var audit = await db.EmergencyIncidentEvents.IgnoreQueryFilters().SingleAsync();
        audit.TenantId.Should().Be("tenant-test");
        audit.IncidentId.Should().Be(incident.Id);
    }

    [Fact]
    public async Task DeviceLocation_InvalidToken_DoesNotChangeLocation()
    {
        await using var db = CreateDatabase(null);
        var ambulance = Ambulance.Create("Test", "GPS-1", 41, 29).Value;
        ambulance.SetTenant("tenant-test");
        ambulance.SetDeviceTokenHash(new string('A', 64));
        db.Ambulances.Add(ambulance);
        await db.SaveChangesAsync();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.UpdateAmbulanceDeviceLocation(ambulance.Id, new(42, 30, 10), new string('B', 64), CancellationToken.None);

        result.Should().BeOfType<UnauthorizedResult>();
        ambulance.Latitude.Should().Be(41);
    }

    [Fact]
    public async Task CreateAmbulance_StoresPhoneAndReturnsItInFleet()
    {
        await using var db = CreateDatabase();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.CreateAmbulance(new("Test", "TEST-1", 41, 29, " +90 555 123 45 67 "), CancellationToken.None);

        var created = result.Should().BeOfType<CreatedAtActionResult>().Subject.Value
            .Should().BeOfType<EmergencyController.AmbulanceResponse>().Subject;
        created.PhoneNumber.Should().Be("+90 555 123 45 67");
        (await db.Ambulances.SingleAsync()).PhoneNumber.Should().Be(created.PhoneNumber);
        var fleet = (await controller.GetAmbulances(CancellationToken.None))
            .Should().BeOfType<OkObjectResult>().Subject.Value
            .Should().BeAssignableTo<IEnumerable<EmergencyController.AmbulanceResponse>>().Subject;
        fleet.Should().ContainSingle().Which.PhoneNumber.Should().Be(created.PhoneNumber);
    }

    [Fact]
    public async Task CreateAmbulance_InvalidPhone_IsRejected()
    {
        await using var db = CreateDatabase();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.CreateAmbulance(new("Test", "TEST-1", 41, 29, "123"), CancellationToken.None);

        result.Should().BeOfType<BadRequestObjectResult>();
        (await db.Ambulances.CountAsync()).Should().Be(0);
    }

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

    [Fact]
    public async Task CancelAssignment_LeavesIncidentOpenAndAmbulanceReturning()
    {
        await using var db = CreateDatabase();
        var adminId = Guid.NewGuid();
        var ambulance = Ambulance.Create("Test", "TEST-1", 41, 29).Value;
        ambulance.SetTenant("tenant-test");
        ambulance.UpdateStatus(AmbulanceStatus.Dispatched);
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        incident.SetTenant("tenant-test");
        incident.AssignOperator(adminId);
        incident.AssignAmbulance(ambulance.Id);
        db.Ambulances.Add(ambulance);
        db.EmergencyIncidents.Add(incident);
        await db.SaveChangesAsync();
        var controller = CreateAdminController(db, adminId);

        var result = await controller.CancelAmbulanceAssignment(incident.Id, CancellationToken.None);

        result.Should().BeOfType<OkObjectResult>();
        incident.Status.Should().Be(EmergencyIncidentStatus.OperatorAssigned);
        incident.AmbulanceId.Should().BeNull();
        ambulance.Status.Should().Be(AmbulanceStatus.Returning);
        var audit = await db.EmergencyIncidentEvents.SingleAsync();
        audit.Type.Should().Be(EmergencyIncidentEventType.AmbulanceAssignmentCancelled);
        audit.Details.Should().Contain(ambulance.Id.ToString());
        (await controller.CancelAmbulanceAssignment(incident.Id, CancellationToken.None)).Should().BeOfType<ConflictObjectResult>();
        (await controller.UpdateAmbulanceStatus(ambulance.Id, new(AmbulanceStatus.Available), CancellationToken.None))
            .Should().BeOfType<OkObjectResult>();
        var statusAudit = await db.EmergencyIncidentEvents.SingleAsync(item => item.Type == EmergencyIncidentEventType.AmbulanceStatusChanged);
        statusAudit.IncidentId.Should().Be(incident.Id);
    }

    [Fact]
    public async Task CancelAssignment_OtherOperatorsIncident_IsForbidden()
    {
        await using var db = CreateDatabase();
        var incident = EmergencyIncident.Create(Guid.NewGuid(), 41, 29, null, null).Value;
        incident.SetTenant("tenant-test");
        incident.AssignOperator(Guid.NewGuid());
        incident.AssignAmbulance(Guid.NewGuid());
        db.EmergencyIncidents.Add(incident);
        await db.SaveChangesAsync();
        var controller = CreateAdminController(db, Guid.NewGuid());

        var result = await controller.CancelAmbulanceAssignment(incident.Id, CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        incident.Status.Should().Be(EmergencyIncidentStatus.Dispatched);
    }

    private static AppDbContext CreateDatabase(string? tenantId = "tenant-test")
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(warnings => warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)).Options;
        var tenant = Substitute.For<ITenantService>();
        tenant.GetCurrentTenantId().Returns(tenantId);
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

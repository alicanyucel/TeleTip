using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Controllers;
using NSubstitute;

namespace MyProject.Tests.WebAPI;

public sealed class AuthControllerTests
{
    [Fact]
    public async Task RegisterPatient_CreatesMatchingProfileAndReturnsUsableJwt()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db);
        var request = new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Patient",
            Email = "patient@example.com",
            Password = "A-strong-password-123",
            Role = "Patient",
            PhoneNumber = "+90 555 123 45 67",
            DateOfBirth = new DateOnly(1990, 1, 1)
        };

        var registration = await controller.Register(request, CancellationToken.None);

        var registrationResponse = registration.Should().BeOfType<OkObjectResult>().Subject.Value
            .Should().BeOfType<AuthController.AuthResponse>().Subject;
        registrationResponse.Role.Should().Be("Patient");
        var patient = await db.Patients.IgnoreQueryFilters().SingleAsync();
        patient.Id.Should().Be(registrationResponse.UserId);
        patient.TenantId.Should().Be("tenant-test");
        var account = await db.UserAccounts.IgnoreQueryFilters().SingleAsync();
        account.PasswordHash.Should().NotBe(request.Password);

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(registrationResponse.AccessToken);
        jwt.Claims.Should().Contain(claim => claim.Type == ClaimTypes.Role && claim.Value == "Patient");
        jwt.Claims.Should().Contain(claim => claim.Type == "tenant_id" && claim.Value == "tenant-test");
        jwt.Claims.Should().Contain(claim => claim.Type == JwtRegisteredClaimNames.Sub && claim.Value == patient.Id.ToString());

        var login = await controller.Login(new AuthController.LoginRequest
        {
            Email = "PATIENT@example.com",
            Password = request.Password
        }, CancellationToken.None);

        login.Should().BeOfType<OkObjectResult>();
    }

    [Fact]
    public async Task RegisterDoctor_CreatesDoctorProfileUsingAccountId()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db, doctorRegistrationKey: "doctor-invite-secret");

        var result = await controller.Register(new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Doctor",
            Email = "doctor@example.com",
            Password = "A-strong-password-123",
            Role = "Doctor",
            PhoneNumber = "+90 555 123 45 67",
            Specialization = "Cardiology",
            LicenseNumber = "LIC-TEST-1",
            DoctorRegistrationKey = "doctor-invite-secret"
        }, CancellationToken.None);

        var response = result.Should().BeOfType<OkObjectResult>().Subject.Value
            .Should().BeOfType<AuthController.AuthResponse>().Subject;
        response.Role.Should().Be("Doctor");
        (await db.Doctors.IgnoreQueryFilters().SingleAsync()).Id.Should().Be(response.UserId);
    }

    [Fact]
    public async Task RegisterDoctor_RequiresConfiguredRegistrationKey()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db);

        var result = await controller.Register(new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Doctor",
            Email = "doctor@example.com",
            Password = "A-strong-password-123",
            Role = "Doctor",
            PhoneNumber = "+90 555 123 45 67",
            Specialization = "Cardiology",
            LicenseNumber = "LIC-TEST-1"
        }, CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.UserAccounts.IgnoreQueryFilters().CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RegisterOperator_RequiresConfiguredRegistrationKey()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db);

        var result = await controller.Register(new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Operator",
            Email = "operator@example.com",
            Password = "A-strong-password-123",
            Role = "Operator",
            PhoneNumber = "+90 555 123 45 67"
        }, CancellationToken.None);

        result.Should().BeOfType<ForbidResult>();
        (await db.UserAccounts.IgnoreQueryFilters().CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task RegisterOperator_WithRegistrationKey_ReturnsOperatorRole()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db, operatorRegistrationKey: "operator-invite-secret");

        var result = await controller.Register(new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Operator",
            Email = "operator@example.com",
            Password = "A-strong-password-123",
            Role = "Operator",
            PhoneNumber = "+90 555 123 45 67",
            OperatorRegistrationKey = "operator-invite-secret"
        }, CancellationToken.None);

        var response = result.Should().BeOfType<OkObjectResult>().Subject.Value
            .Should().BeOfType<AuthController.AuthResponse>().Subject;
        response.Role.Should().Be("Operator");
        (await db.UserAccounts.IgnoreQueryFilters().SingleAsync()).Role.Should().Be("Operator");
    }

    [Fact]
    public async Task LoginWithIncorrectPassword_ReturnsUnauthorized()
    {
        await using var db = CreateDatabase();
        var controller = CreateController(db);
        await controller.Register(new AuthController.RegisterRequest
        {
            FirstName = "Test",
            LastName = "Patient",
            Email = "patient@example.com",
            Password = "A-strong-password-123",
            Role = "Patient",
            PhoneNumber = "+90 555 123 45 67",
            DateOfBirth = new DateOnly(1990, 1, 1)
        }, CancellationToken.None);

        var result = await controller.Login(new AuthController.LoginRequest
        {
            Email = "patient@example.com",
            Password = "wrong-password"
        }, CancellationToken.None);

        result.Should().BeOfType<UnauthorizedObjectResult>();
    }

    private static AppDbContext CreateDatabase()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        var tenantService = Substitute.For<ITenantService>();
        tenantService.GetCurrentTenantId().Returns((string?)null);
        var db = new AppDbContext(options, Substitute.For<IPublisher>(), tenantService);
        db.Database.EnsureCreated();
        return db;
    }

    private static AuthController CreateController(
        AppDbContext db,
        string? doctorRegistrationKey = null,
        string? operatorRegistrationKey = null)
    {
        var settings = new Dictionary<string, string?>
        {
            ["Auth:TenantId"] = "tenant-test",
            ["Auth:DoctorRegistrationKey"] = doctorRegistrationKey,
            ["Auth:OperatorRegistrationKey"] = operatorRegistrationKey,
            ["Jwt:Issuer"] = "TeleTip.Tests",
            ["Jwt:Audience"] = "TeleTip.Tests.Client",
            ["Jwt:SecretKey"] = "test-jwt-signing-secret-with-at-least-32-bytes"
        };
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        return new AuthController(db, configuration, new PasswordHasher<UserAccount>(),
            new Microsoft.Extensions.Caching.Memory.MemoryCache(
                new Microsoft.Extensions.Caching.Memory.MemoryCacheOptions()));
    }
}

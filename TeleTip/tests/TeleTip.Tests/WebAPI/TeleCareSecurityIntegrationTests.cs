using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Controllers;
using NSubstitute;

namespace MyProject.Tests.WebAPI;

public sealed class TeleCareSecurityIntegrationTests
{
    [Fact]
    public async Task EndpointCount_ReportsAtLeast300MappedRoutes()
    {
        await using var application = await SecurityTestApplication.StartAsync();

        var response = await application.Client.GetAsync("/api/endpoints/count");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("totalEndpoints").GetInt32().Should().BeGreaterThanOrEqualTo(300);
    }

    [Fact]
    public async Task AnonymousUser_CannotReadChatHistory()
    {
        await using var application = await SecurityTestApplication.StartAsync();

        var response = await application.Client.GetAsync($"/api/telecare/chat-messages?consultationId={Guid.NewGuid()}");

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Patient_CannotEnumeratePatientRecords()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.GetAsync("/api/telecare/patients");

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Patient_CannotReadAnotherPatientsRecordByChangingId()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var currentPatient = Patient.Create("Current", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1991, 1, 1)).Value;
        await application.SeedAsync(currentPatient, otherPatient);
        application.AuthenticateAs("Patient", currentPatient.Id);

        var response = await application.Client.GetAsync($"/api/telecare/patients/{otherPatient.Id}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await response.Content.ReadAsStringAsync()).Should().NotContain("Other");
    }

    [Fact]
    public async Task TenantFilter_UsesTheCurrentAuthenticatedTenantForEachContext()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctorA = Doctor.Create("Tenant", "A", "General", "LIC-A").Value;
        var patientA = Patient.Create("Tenant", "A", new DateOnly(1990, 1, 1)).Value;
        var doctorB = Doctor.Create("Tenant", "B", "General", "LIC-B").Value;
        var patientB = Patient.Create("Tenant", "B", new DateOnly(1991, 1, 1)).Value;
        doctorA.SetTenant("tenant-a");
        patientA.SetTenant("tenant-a");
        doctorB.SetTenant("tenant-b");
        patientB.SetTenant("tenant-b");
        var consultationA = TelemedicineConsultation.Create(patientA.Id, doctorA.Id, DateTime.UtcNow).Value;
        consultationA.SetTenant("tenant-a");
        var consultationB = TelemedicineConsultation.Create(patientB.Id, doctorB.Id, DateTime.UtcNow).Value;
        consultationB.SetTenant("tenant-b");
        await application.SeedAsync(doctorA, patientA, consultationA, doctorB, patientB, consultationB);

        application.AuthenticateAs("Doctor", doctorA.Id, "tenant-a");
        var responseA = await application.Client.GetAsync("/api/telecare/patients");
        application.AuthenticateAs("Doctor", doctorB.Id, "tenant-b");
        var responseB = await application.Client.GetAsync("/api/telecare/patients");

        using var contentA = JsonDocument.Parse(await responseA.Content.ReadAsStringAsync());
        using var contentB = JsonDocument.Parse(await responseB.Content.ReadAsStringAsync());
        contentA.RootElement.EnumerateArray().Select(patient => patient.GetProperty("id").GetGuid())
            .Should().ContainSingle().Which.Should().Be(patientA.Id);
        contentB.RootElement.EnumerateArray().Select(patient => patient.GetProperty("id").GetGuid())
            .Should().ContainSingle().Which.Should().Be(patientB.Id);
    }

    [Fact]
    public async Task MissingTenantClaim_CannotReadTenantScopedRecords()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-1").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        await application.SeedAsync(doctor, patient, consultation);
        application.AuthenticateAs("Doctor", doctor.Id, tenantId: null);

        var response = await application.Client.GetAsync("/api/telecare/patients");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task ForgedTenantHeader_CannotExpandDoctorPatientList()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Other", "Tenant Doctor", "General", "LIC-OTHER").Value;
        var patient = Patient.Create("Other", "Tenant Patient", new DateOnly(1990, 1, 1)).Value;
        doctor.SetTenant("other-tenant");
        patient.SetTenant("other-tenant");
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        consultation.SetTenant("other-tenant");
        await application.SeedAsync(doctor, patient, consultation);
        application.AuthenticateAs("Doctor", Guid.NewGuid());
        application.Client.DefaultRequestHeaders.Add("X-Tenant-Id", "other-tenant");

        var response = await application.Client.GetAsync("/api/telecare/patients");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Patient_CannotGenerateAiAnalysis()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.PostAsJsonAsync("/api/telecare/analyses/generate", new
        {
            patientId = patient.Id,
            type = "General"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Doctor_CannotGenerateAiAnalysisForUnassignedPatient()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-1").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(doctor, patient);
        application.AuthenticateAs("Doctor", doctor.Id);

        var response = await application.Client.PostAsJsonAsync("/api/telecare/analyses/generate", new
        {
            patientId = patient.Id,
            type = "General"
        });

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Doctor_CannotReadChatHistoryForUnassignedConsultation()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Assigned", "Doctor", "General", "LIC-1").Value;
        var otherDoctor = Doctor.Create("Other", "Doctor", "General", "LIC-2").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, otherDoctor.Id, DateTime.UtcNow).Value;
        var message = ChatMessage.Create(consultation.Id, otherDoctor.Id.ToString(),
            ConsultationParticipantRole.Doctor, "private consultation message").Value;
        await application.SeedAsync(doctor, otherDoctor, patient, consultation, message);
        application.AuthenticateAs("Doctor", doctor.Id);

        var response = await application.Client.GetAsync(
            $"/api/telecare/chat-messages?consultationId={consultation.Id}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await response.Content.ReadAsStringAsync()).Should().NotContain("private consultation message");
    }

    [Fact]
    public async Task AssignedPatient_CanReadOnlyTheirPagedChatHistory()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Assigned", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1991, 1, 1)).Value;
        var doctor = Doctor.Create("Assigned", "Doctor", "General", "LIC-1").Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var unrelatedConsultation = TelemedicineConsultation.Create(otherPatient.Id, doctor.Id, DateTime.UtcNow).Value;
        var firstMessage = ChatMessage.Create(consultation.Id, doctor.Id.ToString(),
            ConsultationParticipantRole.Doctor, "first message").Value;
        var secondMessage = ChatMessage.Create(consultation.Id, patient.Id.ToString(),
            ConsultationParticipantRole.Patient, "second message").Value;
        var unrelatedMessage = ChatMessage.Create(unrelatedConsultation.Id, otherPatient.Id.ToString(),
            ConsultationParticipantRole.Patient, "unrelated private message").Value;
        await application.SeedAsync(patient, otherPatient, doctor, consultation,
            unrelatedConsultation, firstMessage, secondMessage, unrelatedMessage);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.GetAsync(
            $"/api/telecare/chat-messages?consultationId={consultation.Id}&page=1&pageSize=1");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("totalCount").GetInt32().Should().Be(2);
        content.RootElement.GetProperty("page").GetInt32().Should().Be(1);
        content.RootElement.GetProperty("pageSize").GetInt32().Should().Be(1);
        var items = content.RootElement.GetProperty("items");
        items.GetArrayLength().Should().Be(1);
        items[0].GetProperty("message").GetString().Should().BeOneOf("first message", "second message");
        content.RootElement.ToString().Should().NotContain("unrelated private message");
    }

    [Fact]
    public async Task Patient_CanUpdateOwnProfile_ButCannotUpdateAnotherPatient()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Original", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1991, 1, 1)).Value;
        await application.SeedAsync(patient, otherPatient);
        application.AuthenticateAs("Patient", patient.Id);

        var ownResponse = await application.Client.PutAsJsonAsync($"/api/telecare/patients/{patient.Id}", new
        {
            firstName = "Updated",
            lastName = "Patient",
            dateOfBirth = "1990-01-01",
            phoneNumber = "555-0100",
            email = "updated@example.test"
        });
        var otherResponse = await application.Client.PutAsJsonAsync($"/api/telecare/patients/{otherPatient.Id}", new
        {
            firstName = "Tampered",
            lastName = "Patient",
            dateOfBirth = "1991-01-01"
        });

        ownResponse.StatusCode.Should().Be(HttpStatusCode.NoContent);
        otherResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var updatedPatient = await application.FindPatientAsync(patient.Id);
        updatedPatient!.FirstName.Should().Be("Updated");
    }

    [Fact]
    public async Task Patient_DeleteEndpointSoftDeletesOwnRecordAndHidesItFromQueries()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.DeleteAsync($"/api/telecare/patients/{patient.Id}");

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await application.FindPatientAsync(patient.Id)).Should().BeNull();
        var deletedPatient = await application.FindPatientIgnoringFiltersAsync(patient.Id);
        deletedPatient.Should().NotBeNull();
        deletedPatient!.IsDeleted.Should().BeTrue();
        deletedPatient.DeletedAt.Should().NotBeNull();
    }

    [Fact]
    public async Task Patient_CanExportOwnDataWithoutIncludingAnotherTenant()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("OwnData", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("OtherTenantData", "Patient", new DateOnly(1991, 1, 1)).Value;
        otherPatient.SetTenant("other-tenant");
        var measurement = HealthMeasurement.Create(patient.Id, MeasurementType.HeartRate, 72, "bpm", DateTime.UtcNow).Value;
        await application.SeedAsync(patient, otherPatient, measurement);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.GetAsync("/api/privacy/export");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var content = await response.Content.ReadAsStringAsync();
        content.Should().Contain("OwnData").And.NotContain("OtherTenantData");
        using var export = JsonDocument.Parse(content);
        export.RootElement.GetProperty("healthMeasurements").GetArrayLength().Should().Be(1);
    }

    [Fact]
    public async Task Patient_CanSubmitAndListOwnPrivacyRequests()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var accessResponse = await application.Client.PostAsJsonAsync("/api/privacy/requests", new
        {
            type = "Access",
            details = "Verilerimin bir kopyasını istiyorum."
        });
        var deletionResponse = await application.Client.PostAsJsonAsync("/api/privacy/deletion-requests", new
        {
            details = "Silme talebimin değerlendirilmesini istiyorum."
        });
        var requestsResponse = await application.Client.GetAsync("/api/privacy/requests");

        accessResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        deletionResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        requestsResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var requests = JsonDocument.Parse(await requestsResponse.Content.ReadAsStringAsync());
        requests.RootElement.GetArrayLength().Should().Be(2);
        requests.RootElement.EnumerateArray().Select(item => item.GetProperty("type").GetString())
            .Should().Contain(new[] { "Access", "Deletion" });
    }

    [Fact]
    public async Task Doctor_ExportDoesNotIncludePatientMedicalData()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("OwnDoctor", "Profile", "General", "LICENSE-1").Value;
        var patient = Patient.Create("PrivatePatient", "Profile", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        consultation.Complete("PrivateClinicalNote");
        await application.SeedAsync(doctor, patient, consultation);
        application.AuthenticateAs("Doctor", doctor.Id);

        var response = await application.Client.GetAsync("/api/privacy/export");
        var content = await response.Content.ReadAsStringAsync();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        content.Should().Contain("OwnDoctor").And.NotContain("PrivatePatient").And.NotContain("PrivateClinicalNote");
        using var export = JsonDocument.Parse(content);
        export.RootElement.TryGetProperty("consultations", out _).Should().BeFalse();
    }

    [Fact]
    public async Task Patient_CannotSubmitPrivacyRequestForAnotherTenant()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Other", "Tenant", new DateOnly(1990, 1, 1)).Value;
        patient.SetTenant("other-tenant");
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.PostAsJsonAsync("/api/privacy/requests", new
        {
            type = "Access",
            details = "Please export my data."
        });

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    private sealed class SecurityTestApplication : IAsyncDisposable
    {
        private readonly WebApplication _application;

        private SecurityTestApplication(WebApplication application)
        {
            _application = application;
            Client = application.GetTestClient();
        }

        public HttpClient Client { get; }

        public static async Task<SecurityTestApplication> StartAsync()
        {
            var builder = WebApplication.CreateBuilder();
            var databaseName = Guid.NewGuid().ToString();
            builder.WebHost.UseTestServer();
            builder.Services.AddControllers().AddApplicationPart(typeof(TeleCareController).Assembly);
            builder.Services.AddDbContext<AppDbContext>(options =>
                options.UseInMemoryDatabase(databaseName));
            builder.Services.AddSingleton<IPublisher>(Substitute.For<IPublisher>());
            builder.Services.AddHttpContextAccessor();
            builder.Services.AddScoped<ITenantService, TestTenantService>();
            builder.Services.AddSingleton(Substitute.For<ISender>());
            builder.Services.AddAuthentication("Test")
                .AddScheme<AuthenticationSchemeOptions, TestAuthenticationHandler>("Test", _ => { });
            builder.Services.AddAuthorization(options =>
            {
                options.AddPolicy("Doctor", policy => policy.RequireRole("Doctor"));
                options.AddPolicy("Patient", policy => policy.RequireRole("Patient"));
                options.AddPolicy("DoctorOrPatient", policy => policy.RequireRole("Doctor", "Patient"));
            });

            var application = builder.Build();
            application.UseAuthentication();
            application.UseAuthorization();
            application.MapControllers();
            await application.StartAsync();
            return new SecurityTestApplication(application);
        }

        public void AuthenticateAs(string role, Guid userId, string? tenantId = "test-tenant")
        {
            Client.DefaultRequestHeaders.Remove("X-Test-Role");
            Client.DefaultRequestHeaders.Remove("X-Test-User");
            Client.DefaultRequestHeaders.Remove("X-Test-Tenant");
            Client.DefaultRequestHeaders.Add("X-Test-Role", role);
            Client.DefaultRequestHeaders.Add("X-Test-User", userId.ToString());
            if (!string.IsNullOrWhiteSpace(tenantId))
                Client.DefaultRequestHeaders.Add("X-Test-Tenant", tenantId);
        }

        public async Task SeedAsync(params object[] entities)
        {
            await using var scope = _application.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            foreach (var entity in entities.OfType<MyProject.Domain.Abstractions.Entity>())
                entity.SetTenant(entity.TenantId ?? "test-tenant");
            db.AddRange(entities);
            await db.SaveChangesAsync();
        }

        public async Task<Patient?> FindPatientAsync(Guid id)
        {
            await using var scope = _application.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            return await db.Patients.IgnoreQueryFilters()
                .SingleOrDefaultAsync(patient => patient.Id == id && !patient.IsDeleted);
        }

        public async Task<Patient?> FindPatientIgnoringFiltersAsync(Guid id)
        {
            await using var scope = _application.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            return await db.Patients.IgnoreQueryFilters().SingleOrDefaultAsync(patient => patient.Id == id);
        }

        public async ValueTask DisposeAsync()
        {
            Client.Dispose();
            await _application.DisposeAsync();
        }
    }

    private sealed class TestTenantService(IHttpContextAccessor httpContextAccessor) : ITenantService
    {
        public string? GetCurrentTenantId()
        {
            var principal = httpContextAccessor.HttpContext?.User;
            if (principal?.Identity?.IsAuthenticated != true)
                return null;

            var tenantIds = principal.FindAll("tenant_id")
                .Select(claim => claim.Value)
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Distinct(StringComparer.Ordinal)
                .Take(2)
                .ToArray();
            return tenantIds.Length == 1 ? tenantIds[0] : null;
        }
    }

    private sealed class TestAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (!Request.Headers.TryGetValue("X-Test-Role", out var roles) ||
                !Request.Headers.TryGetValue("X-Test-User", out var userIds))
            {
                return Task.FromResult(AuthenticateResult.NoResult());
            }

            var claims = new List<Claim>
            {
                new("sub", userIds.ToString()),
                new(ClaimTypes.Role, roles.ToString())
            };
            if (Request.Headers.TryGetValue("X-Test-Tenant", out var tenantIds) && !string.IsNullOrWhiteSpace(tenantIds))
                claims.Add(new Claim("tenant_id", tenantIds.ToString()));
            var identity = new ClaimsIdentity(claims, Scheme.Name);
            var ticket = new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(ticket));
        }
    }
}

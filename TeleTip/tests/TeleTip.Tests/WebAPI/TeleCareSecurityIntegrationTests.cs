using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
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
using MyProject.Application.Abstractions.Notifications;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Abstractions;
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
    public async Task Admin_CanListAndSummarizeAllCareActionItems()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var firstItem = CareActionItem.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            "Call patient", DateTime.UtcNow.AddDays(-1)).Value;
        var secondItem = CareActionItem.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            "Review medication", DateTime.UtcNow.AddDays(-2)).Value;
        secondItem.SetStatus(CareActionItemStatus.InProgress).IsSuccess.Should().BeTrue();
        await application.SeedAsync(firstItem, secondItem);
        application.AuthenticateAs("Admin", Guid.NewGuid());

        var listResponse = await application.Client.GetAsync("/api/care-action-items?page=1&pageSize=50");
        listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var listContent = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync());
        listContent.RootElement.GetProperty("totalCount").GetInt32().Should().Be(2);
        listContent.RootElement.GetProperty("items").GetArrayLength().Should().Be(2);

        var summaryResponse = await application.Client.GetAsync("/api/care-action-items/summary");
        summaryResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var summaryContent = JsonDocument.Parse(await summaryResponse.Content.ReadAsStringAsync());
        var statusCounts = summaryContent.RootElement.GetProperty("statusCounts").EnumerateArray().ToArray();
        statusCounts.Length.Should().Be(2);
        statusCounts.Sum(item => item.GetProperty("count").GetInt32()).Should().Be(2);
        summaryContent.RootElement.GetProperty("overdueOpenItems").GetInt32().Should().Be(2);
    }

    [Fact]
    public async Task PatientProfileSections_ReturnSummariesAndPagedRecords()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1990, 1, 1)).Value;
        var now = DateTime.UtcNow;
        var doctorId = Guid.NewGuid();
        await application.SeedAsync(patient, otherPatient,
            PatientSymptomEntry.Create(patient.Id, "Baş ağrısı", 4, null, now.AddHours(-1)).Value,
            PatientSymptomEntry.Create(patient.Id, "Baş ağrısı", 6, null, now.AddHours(-2)).Value,
            PatientSymptomEntry.Create(patient.Id, "Yorgunluk", 2, null, now.AddHours(-3)).Value,
            HealthMeasurement.Create(patient.Id, MeasurementType.HeartRate, 70, "bpm", now.AddHours(-1)).Value,
            HealthMeasurement.Create(patient.Id, MeasurementType.HeartRate, 90, "bpm", now.AddHours(-2)).Value,
            PatientCarePlan.Create(patient.Id, doctorId, "Birinci plan", null, now.AddDays(-1), null).Value,
            PatientCarePlan.Create(patient.Id, doctorId, "İkinci plan", null, now.AddDays(-2), null).Value);
        application.AuthenticateAs("Patient", patient.Id);

        var root = $"/api/telecare/patients/{patient.Id}";
        var range = $"fromUtc={Uri.EscapeDataString(now.AddDays(-1).ToString("O"))}&toUtc={Uri.EscapeDataString(now.AddMinutes(1).ToString("O"))}";
        var symptomResponse = await application.Client.GetAsync($"{root}/symptoms?{range}&page=2&pageSize=1");
        symptomResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var symptomPage = JsonDocument.Parse(await symptomResponse.Content.ReadAsStringAsync());
        symptomPage.RootElement.GetProperty("totalCount").GetInt32().Should().Be(3);
        symptomPage.RootElement.GetProperty("items")[0].GetProperty("severity").GetInt32().Should().Be(6);
        var emptySymptomsResponse = await application.Client.GetAsync($"{root}/symptoms?{range}&page=2147483647&pageSize=100");
        emptySymptomsResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var emptySymptoms = JsonDocument.Parse(await emptySymptomsResponse.Content.ReadAsStringAsync());
        emptySymptoms.RootElement.GetProperty("items").GetArrayLength().Should().Be(0);

        var symptomSummaryResponse = await application.Client.GetAsync($"{root}/symptoms/summary?{range}");
        symptomSummaryResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var symptomSummary = JsonDocument.Parse(await symptomSummaryResponse.Content.ReadAsStringAsync());
        symptomSummary.RootElement.GetProperty("mostFrequentSymptoms")[0].GetProperty("count").GetInt32().Should().Be(2);

        var measurementResponse = await application.Client.GetAsync($"{root}/measurement-insights/summary?{range}");
        measurementResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var measurements = JsonDocument.Parse(await measurementResponse.Content.ReadAsStringAsync());
        measurements.RootElement.GetProperty("types")[0].GetProperty("average").GetDecimal().Should().Be(80);

        var planResponse = await application.Client.GetAsync($"{root}/care-plans?page=2&pageSize=1");
        planResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var plans = JsonDocument.Parse(await planResponse.Content.ReadAsStringAsync());
        plans.RootElement.GetProperty("totalCount").GetInt32().Should().Be(2);
        plans.RootElement.GetProperty("items")[0].GetProperty("title").GetString().Should().Be("İkinci plan");
        var emptyPlansResponse = await application.Client.GetAsync($"{root}/care-plans?page=2147483647&pageSize=100");
        emptyPlansResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var emptyPlans = JsonDocument.Parse(await emptyPlansResponse.Content.ReadAsStringAsync());
        emptyPlans.RootElement.GetProperty("items").GetArrayLength().Should().Be(0);

        var deniedResponse = await application.Client.GetAsync($"/api/telecare/patients/{otherPatient.Id}/symptoms/summary?{range}");
        deniedResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Patient_CanRegisterIoTDeviceForSelf()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);
        var deviceId = Guid.NewGuid();
        application.Sender.Send(Arg.Any<CreateIoTDeviceCommand>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(deviceId));

        var response = await application.Client.PostAsJsonAsync("/api/iot/devices", new
        {
            patientId = patient.Id,
            name = "Galaxy Watch",
            serialNumber = "WATCH-001",
            type = DeviceType.SmartWatch,
            deviceId
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("id").GetGuid().Should().Be(deviceId);
        content.RootElement.GetProperty("patientId").GetGuid().Should().Be(patient.Id);
        content.RootElement.GetProperty("isActive").GetBoolean().Should().BeTrue();
        await application.Sender.Received(1).Send(
            Arg.Is<CreateIoTDeviceCommand>(command => command.PatientId == patient.Id &&
                command.Name == "Galaxy Watch" && command.SerialNumber == "WATCH-001" &&
                command.Type == DeviceType.SmartWatch && command.DeviceId == deviceId), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Patient_CannotRegisterIoTDeviceForAnotherPatient()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient, otherPatient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.PostAsJsonAsync("/api/iot/devices", new
        {
            patientId = otherPatient.Id,
            name = "Galaxy Watch",
            serialNumber = "WATCH-002",
            type = DeviceType.SmartWatch
        });

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await application.Sender.DidNotReceive().Send(
            Arg.Any<CreateIoTDeviceCommand>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task PatientAgenda_IsSharedWithAssignedDoctorAndTracksFollowUp()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-AGENDA").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherDoctor = Doctor.Create("Other", "Doctor", "General", "LIC-OTHER-AGENDA").Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow.AddDays(1)).Value;
        await application.SeedAsync(doctor, patient, otherDoctor, consultation);

        application.AuthenticateAs("Patient", patient.Id);
        var createResponse = await application.Client.PostAsJsonAsync(
            $"/api/telecare/consultations/{consultation.Id}/patient-agenda", new
            {
                text = "Ask about recurring headaches",
                category = PatientConsultationAgendaCategory.Symptom,
                priority = PatientConsultationAgendaPriority.Important
            });
        createResponse.StatusCode.Should().Be(HttpStatusCode.Created);
        using var created = JsonDocument.Parse(await createResponse.Content.ReadAsStringAsync());
        var itemId = created.RootElement.GetProperty("id").GetGuid();
        created.RootElement.GetProperty("status").GetString().Should().Be("Open");

        application.AuthenticateAs("Doctor", otherDoctor.Id);
        var deniedResponse = await application.Client.GetAsync(
            $"/api/telecare/consultations/{consultation.Id}/patient-agenda");
        deniedResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);

        application.AuthenticateAs("Doctor", doctor.Id);
        var listResponse = await application.Client.GetAsync(
            $"/api/telecare/consultations/{consultation.Id}/patient-agenda");
        listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var list = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync());
        list.RootElement.GetArrayLength().Should().Be(1);
        list.RootElement[0].GetProperty("text").GetString().Should().Be("Ask about recurring headaches");
        var reviewResponse = await application.Client.PostAsJsonAsync(
            $"/api/telecare/consultations/{consultation.Id}/patient-agenda/{itemId}/review", new
            {
                status = PatientConsultationAgendaStatus.FollowUpNeeded,
                clinicianNote = "Discuss symptom diary at follow-up"
            });
        reviewResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var reviewed = JsonDocument.Parse(await reviewResponse.Content.ReadAsStringAsync());
        reviewed.RootElement.GetProperty("status").GetString().Should().Be("FollowUpNeeded");
        reviewed.RootElement.GetProperty("clinicianNote").GetString().Should().Be("Discuss symptom diary at follow-up");

        application.AuthenticateAs("Patient", patient.Id);
        var editResponse = await application.Client.PutAsJsonAsync(
            $"/api/telecare/consultations/{consultation.Id}/patient-agenda/{itemId}", new
            {
                text = "Edit after review",
                category = PatientConsultationAgendaCategory.Question,
                priority = PatientConsultationAgendaPriority.Standard
            });
        editResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task PreConsultationSummary_IncludesPatientSymptomJournalAndAgenda()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-SOAP-AGENDA").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow.AddDays(1)).Value;
        var symptom = PatientSymptomEntry.Create(patient.Id, "Dizziness after exercise", 4,
            "Started this week", DateTime.UtcNow.AddHours(-2)).Value;
        var episode = PatientSymptomEpisodeProfile.Create(symptom.Id, patient.Id, DateTime.UtcNow.AddHours(-3),
            15, "Head", "Exercise", "Sitting down", "None noted", SymptomActivityImpact.Mild).Value;
        var agenda = PatientConsultationAgendaItem.Create(consultation.Id, patient.Id,
            "Ask whether I should track these episodes", PatientConsultationAgendaCategory.Question,
            PatientConsultationAgendaPriority.Important).Value;
        var analysis = AiAnalysis.Create(patient.Id, AnalysisType.SoapPreConsultationSummary,
            "SOAP draft", null, consultation.Id).Value;
        await application.SeedAsync(doctor, patient, consultation, symptom, episode, agenda, analysis);
        application.Sender.Send(Arg.Any<GenerateAiAnalysisCommand>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(analysis.Id));
        application.AuthenticateAs("Doctor", doctor.Id);

        var response = await application.Client.PostAsJsonAsync("/api/telecare/analyses/pre-consultation-summary", new
        {
            patientId = patient.Id,
            consultationId = consultation.Id
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        await application.Sender.Received(1).Send(Arg.Is<GenerateAiAnalysisCommand>(command =>
            command.Type == AnalysisType.SoapPreConsultationSummary &&
            command.AdditionalContext!.Contains("Dizziness after exercise") &&
            command.AdditionalContext.Contains("Ask whether I should track these episodes") &&
            command.AdditionalContext.Contains("Sitting down")), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task SymptomMedicationContext_MatchesNearestPriorRecordedDose()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-CONTEXT").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var now = DateTime.UtcNow;
        var prescription = Prescription.Create(patient.Id, doctor.Id, "Medicine A", "1 tablet", "As prescribed").Value;
        var olderPrescription = Prescription.Create(patient.Id, doctor.Id, "Medicine B", "1 tablet", "As prescribed").Value;
        var dose = MedicationAdherenceEntry.Create(patient.Id, prescription.Id, MedicationAdherenceStatus.Taken,
            now.AddHours(-2), now.AddHours(-2), null).Value;
        var olderDose = MedicationAdherenceEntry.Create(patient.Id, olderPrescription.Id, MedicationAdherenceStatus.Delayed,
            now.AddHours(-8), now.AddHours(-8), null).Value;
        var symptom = PatientSymptomEntry.Create(patient.Id, "Headache", 5, null, now.AddMinutes(-30)).Value;
        var episodeProfile = PatientSymptomEpisodeProfile.Create(symptom.Id, patient.Id, now.AddHours(-1),
            30, "Left temple", "Bright light", "Rest", "Mild nausea", SymptomActivityImpact.Mild).Value;
        var nearbyMeasurement = HealthMeasurement.Create(patient.Id, MeasurementType.BloodPressure, 118, "mmHg",
            now.AddMinutes(-35)).Value;
        var fartherMeasurement = HealthMeasurement.Create(patient.Id, MeasurementType.BloodPressure, 140, "mmHg",
            now.AddMinutes(-90)).Value;
        await application.SeedAsync(doctor, patient, consultation, prescription, olderPrescription, dose, olderDose,
            symptom, episodeProfile, nearbyMeasurement, fartherMeasurement);
        application.AuthenticateAs("Doctor", doctor.Id);

        var response = await application.Client.GetAsync(
            $"/api/telecare/patients/{patient.Id}/symptoms/consultation-brief?fromUtc={Uri.EscapeDataString(now.AddDays(-1).ToString("O"))}&toUtc={Uri.EscapeDataString(now.ToString("O"))}");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var item = content.RootElement.GetProperty("items").EnumerateArray().Should().ContainSingle().Which;
        item.GetProperty("episodeProfile").GetProperty("bodyLocation").GetString().Should().Be("Left temple");
        item.GetProperty("episodeProfile").GetProperty("activityImpact").GetString().Should().Be("Mild");
        item.GetProperty("nearestPriorMedicationEvent").GetProperty("medicationName").GetString().Should().Be("Medicine A");
        item.GetProperty("nearestPriorMedicationEvent").GetProperty("minutesBeforeSymptom").GetDouble().Should().Be(90);
        var measurement = item.GetProperty("nearbyMeasurements").EnumerateArray().Should().ContainSingle().Which;
        measurement.GetProperty("value").GetDecimal().Should().Be(118);
        measurement.GetProperty("minutesFromSymptom").GetDouble().Should().Be(-5);
        content.RootElement.GetProperty("disclaimer").GetString().Should().Contain("nedensellik");
    }

    [Fact]
    public async Task Patient_CanSaveEpisodeProfileAndAssignedDoctorCanReadIt()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-EPISODE").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var symptom = PatientSymptomEntry.Create(patient.Id, "Headache", 5, null, DateTime.UtcNow).Value;
        await application.SeedAsync(doctor, patient, consultation, symptom);
        application.AuthenticateAs("Patient", patient.Id);

        var path = $"/api/telecare/patients/{patient.Id}/symptoms/{symptom.Id}/episode-profile";
        var saveResponse = await application.Client.PutAsJsonAsync(path, new
        {
            onsetAtUtc = DateTimeOffset.UtcNow.AddHours(-2),
            durationMinutes = 45,
            bodyLocation = "Left temple",
            patientReportedTrigger = "Bright light",
            patientReportedRelief = "Rest",
            associatedSymptoms = "Mild nausea",
            activityImpact = "Moderate"
        });

        saveResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        application.AuthenticateAs("Doctor", doctor.Id);
        var readResponse = await application.Client.GetAsync(path);

        readResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await readResponse.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("bodyLocation").GetString().Should().Be("Left temple");
        content.RootElement.GetProperty("durationMinutes").GetInt32().Should().Be(45);
        content.RootElement.GetProperty("activityImpact").GetString().Should().Be("Moderate");
    }

    [Fact]
    public async Task Patient_CanRequestRoutineReviewForSelf()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        var analysis = AiAnalysis.Create(patient.Id, AnalysisType.NutritionAndSleepRoutineReview,
            "Gönderdiğiniz iki günlük kayıtta öğün saatleri değişken görünüyor. Uyku saatleri girilmediği için uyku düzeni değerlendirilemedi.").Value;
        await application.SeedAsync(analysis);
        application.Sender.Send(Arg.Any<GenerateAiAnalysisCommand>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(Result.Success(analysis.Id)));
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.PostAsJsonAsync(
            $"/api/telecare/patients/{patient.Id}/routine-review", new
            {
                daysRepresented = 2,
                meals = new[]
                {
                    new { mealName = "Kahvaltı", time = "08:30:00", description = "Yumurta ve ekmek" },
                    new { mealName = "Akşam", time = "20:00:00", description = "Sebze yemeği" }
                },
                typicalBedtime = (string?)null,
                typicalWakeTime = (string?)null,
                reportedSleepHours = (decimal?)null,
                sleepQuality = (int?)null,
                nightAwakenings = (int?)null,
                routineNotes = (string?)null,
                consultationId = (Guid?)null
            });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("analysis").GetProperty("summary").GetString()
            .Should().Contain("öğün saatleri değişken");
        content.RootElement.GetProperty("analysis").GetProperty("daysRepresented").GetInt32().Should().Be(2);
        content.RootElement.GetProperty("disclaimer").GetString().Should().Contain("tanısı koymaz");
        await application.Sender.Received(1).Send(Arg.Is<GenerateAiAnalysisCommand>(command =>
            command.PatientId == patient.Id && command.Type == AnalysisType.NutritionAndSleepRoutineReview &&
            command.AdditionalContext!.Contains("mealName")), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Patient_CannotSubmitAnotherPatientsRoutineReview()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var currentPatient = Patient.Create("Current", "Patient", new DateOnly(1990, 1, 1)).Value;
        var otherPatient = Patient.Create("Other", "Patient", new DateOnly(1991, 1, 1)).Value;
        await application.SeedAsync(currentPatient, otherPatient);
        application.AuthenticateAs("Patient", currentPatient.Id);

        var response = await application.Client.PostAsJsonAsync(
            $"/api/telecare/patients/{otherPatient.Id}/routine-review", new
            {
                daysRepresented = 1,
                meals = new[] { new { mealName = "Lunch", time = "12:00:00", description = "Meal" } }
            });

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        await application.Sender.DidNotReceive().Send(
            Arg.Any<GenerateAiAnalysisCommand>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RoutineReview_RejectsOutOfRangeDuration()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        await application.SeedAsync(patient);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.PostAsJsonAsync(
            $"/api/telecare/patients/{patient.Id}/routine-review", new
            {
                daysRepresented = 15,
                meals = new[] { new { mealName = "Lunch", time = "12:00:00", description = "Meal" } }
            });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await application.Sender.DidNotReceive().Send(
            Arg.Any<GenerateAiAnalysisCommand>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Patient_CanReadApprovedCurrentPlainLanguageReport()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-REPORT-LANGUAGE").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var report = MedicalReport.Create(patient.Id, doctor.Id, "Lab report",
            "Mild inflammation is noted. No fracture is identified.", consultation.Id).Value;
        var aiAnalysis = AiAnalysis.Create(patient.Id, AnalysisType.DoctorNoteTranslation,
            "Rapor, hafif bir iltihap bulgusu olduğunu ve kırık görülmediğini söylüyor.", consultationId: consultation.Id).Value;
        var sourceHash = Convert.ToHexString(SHA256.HashData(
            Encoding.UTF8.GetBytes($"{report.Title}\0{report.Content}")));
        var explanation = PatientReportPlainLanguageVersion.Create(report.Id, aiAnalysis.Id, patient.Id,
            doctor.Id, sourceHash, aiAnalysis.AnalysisResult, DateTime.UtcNow).Value;
        explanation.Approve(doctor.Id, sourceHash, DateTime.UtcNow).IsSuccess.Should().BeTrue();
        await application.SeedAsync(doctor, patient, consultation, report, aiAnalysis, explanation);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.GetAsync(
            $"/api/telecare/reports/{report.Id}/plain-language-explanation");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var content = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        content.RootElement.GetProperty("plainLanguageText").GetString()
            .Should().Contain("kırık görülmediğini");
        content.RootElement.GetProperty("status").GetString().Should().Be("Approved");
    }

    [Fact]
    public async Task DoctorCanGenerateApproveAndSharePlainLanguageReport()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-REPORT-WORKFLOW").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var report = MedicalReport.Create(patient.Id, doctor.Id, "Lab report",
            "No fracture is identified.", consultation.Id).Value;
        var aiAnalysis = AiAnalysis.Create(patient.Id, AnalysisType.DoctorNoteTranslation,
            "Kırık görülmediği yazıyor.", consultationId: consultation.Id).Value;
        await application.SeedAsync(doctor, patient, consultation, report, aiAnalysis);
        application.Sender.Send(Arg.Any<GenerateAiAnalysisCommand>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(Result.Success(aiAnalysis.Id)));
        var path = $"/api/telecare/reports/{report.Id}/plain-language-explanation";
        application.AuthenticateAs("Doctor", doctor.Id);

        var draftResponse = await application.Client.PostAsync(path, content: null);
        draftResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using (var draftContent = JsonDocument.Parse(await draftResponse.Content.ReadAsStringAsync()))
            draftContent.RootElement.GetProperty("status").GetString().Should().Be("Draft");

        var approvalResponse = await application.Client.PostAsync($"{path}/approve", content: null);
        approvalResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        application.AuthenticateAs("Patient", patient.Id);
        var patientResponse = await application.Client.GetAsync(path);

        patientResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        using var patientContent = JsonDocument.Parse(await patientResponse.Content.ReadAsStringAsync());
        patientContent.RootElement.GetProperty("plainLanguageText").GetString().Should().Be("Kırık görülmediği yazıyor.");
    }

    [Fact]
    public async Task Patient_CannotReadUnapprovedPlainLanguageReport()
    {
        await using var application = await SecurityTestApplication.StartAsync();
        var doctor = Doctor.Create("Test", "Doctor", "General", "LIC-REPORT-DRAFT").Value;
        var patient = Patient.Create("Test", "Patient", new DateOnly(1990, 1, 1)).Value;
        var consultation = TelemedicineConsultation.Create(patient.Id, doctor.Id, DateTime.UtcNow).Value;
        var report = MedicalReport.Create(patient.Id, doctor.Id, "Lab report", "Doctor-authored source.", consultation.Id).Value;
        var aiAnalysis = AiAnalysis.Create(patient.Id, AnalysisType.DoctorNoteTranslation,
            "Unapproved draft", consultationId: consultation.Id).Value;
        var sourceHash = Convert.ToHexString(SHA256.HashData(
            Encoding.UTF8.GetBytes($"{report.Title}\0{report.Content}")));
        var explanation = PatientReportPlainLanguageVersion.Create(report.Id, aiAnalysis.Id, patient.Id,
            doctor.Id, sourceHash, aiAnalysis.AnalysisResult, DateTime.UtcNow).Value;
        await application.SeedAsync(doctor, patient, consultation, report, aiAnalysis, explanation);
        application.AuthenticateAs("Patient", patient.Id);

        var response = await application.Client.GetAsync(
            $"/api/telecare/reports/{report.Id}/plain-language-explanation");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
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

        private SecurityTestApplication(WebApplication application, ISender sender)
        {
            _application = application;
            Sender = sender;
            Client = application.GetTestClient();
        }

        public HttpClient Client { get; }
        public ISender Sender { get; }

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
            var notificationDelivery = Substitute.For<INotificationDeliveryService>();
            notificationDelivery.SendPatientNotificationAsync(Arg.Any<Notification>(), Arg.Any<CancellationToken>())
                .Returns(Task.CompletedTask);
            builder.Services.AddSingleton(notificationDelivery);
            var sender = Substitute.For<ISender>();
            builder.Services.AddSingleton(sender);
            builder.Services.AddAuthentication("Test")
                .AddScheme<AuthenticationSchemeOptions, TestAuthenticationHandler>("Test", _ => { });
            builder.Services.AddAuthorization(options =>
            {
                options.AddPolicy("Doctor", policy => policy.RequireRole("Doctor"));
                options.AddPolicy("Patient", policy => policy.RequireRole("Patient"));
                options.AddPolicy("DoctorOrPatient", policy => policy.RequireRole("Doctor", "Patient", "Admin"));
            });

            var application = builder.Build();
            application.UseAuthentication();
            application.UseAuthorization();
            application.MapControllers();
            await application.StartAsync();
            return new SecurityTestApplication(application, sender);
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

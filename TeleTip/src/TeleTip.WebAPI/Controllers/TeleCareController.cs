using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Abstractions;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers
{
    [ApiController]
    [Authorize(Policy = "DoctorOrPatient")]
    [Route("api/telecare")]
    public sealed class TeleCareController(ISender sender, AppDbContext db, INotificationDeliveryService notificationDeliveryService) : ControllerBase
    {
        /// <summary>Giriş yapan doktorun danışmanlık ilişkisi bulunan hastalarını; Admin için tüm hastaları listeler.</summary>
        [HttpGet("patients")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> GetPatients(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var patients = identity.IsAdmin
                ? await db.Patients.AsNoTracking().ToListAsync(ct)
                : await db.Patients
                    .AsNoTracking()
                    .Where(patient => db.TelemedicineConsultations.Any(consultation =>
                        consultation.DoctorId == identity.UserId && consultation.PatientId == patient.Id))
                    .ToListAsync(ct);

            return Ok(patients);
        }

        /// <summary>Yetkili hastaya veya hastanın doktoruna hasta profilini döndürür.</summary>
        [HttpGet("patients/{id:guid}")]
        public async Task<IActionResult> GetPatient(Guid id, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, id, identity, ct))
            {
                return NotFound();
            }

            return await SendOne(new GetPatientByIdQuery(id), ct);
        }

        /// <summary>Doktor yetkisiyle yeni bir hasta profili oluşturur.</summary>
        [HttpPost("patients")]
        [Authorize(Policy = "Doctor")]
        public Task<IActionResult> CreatePatient(CreatePatientCommand command, CancellationToken ct) => Create(command, nameof(GetPatient), ct);

        /// <summary>Giriş yapmış kullanıcıya doktor listesini döndürür.</summary>
        [HttpGet("doctors")]
        [Authorize(Policy = "DoctorOrPatient")]
        public Task<IActionResult> GetDoctors(CancellationToken ct) => SendList(new GetDoctorsQuery(), ct);

        /// <summary>Belirtilen doktorun profilini döndürür.</summary>
        [HttpGet("doctors/{id:guid}")]
        [Authorize(Policy = "DoctorOrPatient")]
        public Task<IActionResult> GetDoctor(Guid id, CancellationToken ct) => SendOne(new GetDoctorByIdQuery(id), ct);

        /// <summary>Doktor yetkisiyle yeni bir doktor profili oluşturur.</summary>
        [HttpPost("doctors")]
        [Authorize(Policy = "Doctor")]
        public Task<IActionResult> CreateDoctor(CreateDoctorCommand command, CancellationToken ct) => Create(command, nameof(GetDoctor), ct);

        /// <summary>Giriş yapan doktorun veya hastanın katılımcısı olduğu tele-tıp görüşmelerini listeler.</summary>
        [HttpGet("consultations")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> GetConsultations(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var consultations = await db.TelemedicineConsultations
                .AsNoTracking()
                .Where(consultation => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? consultation.DoctorId == identity.UserId
                    : consultation.PatientId == identity.UserId)
                .ToListAsync(ct);

            return Ok(consultations);
        }

        /// <summary>Görüşme katılımcısına belirtilen tele-tıp görüşmesinin ayrıntılarını döndürür.</summary>
        [HttpGet("consultations/{id:guid}")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> GetConsultation(Guid id, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.IsParticipantAsync(db, id, identity, ct))
            {
                return NotFound();
            }

            return await SendOne(new GetConsultationByIdQuery(id), ct);
        }

        /// <summary>Doktor veya hastanın yalnızca kendisini ilgili tarafa atayabildiği yeni görüşme planlar.</summary>
        [HttpPost("consultations")]
        [Authorize(Policy = "DoctorOrPatient")]
        public Task<IActionResult> CreateConsultation(CreateConsultationCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor && command.DoctorId != identity.UserId) ||
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient && command.PatientId != identity.UserId))
            {
                return Task.FromResult<IActionResult>(Forbid());
            }

            return Create(command, nameof(GetConsultation), ct);
        }

        /// <summary>Kullanıcının erişim yetkisi bulunan hastalara ait bağlı sağlık cihazlarını listeler.</summary>
        [HttpGet("devices")]
        public async Task<IActionResult> GetDevices(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var devices = await db.IoTDevices.AsNoTracking()
                .Where(device => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == device.PatientId)
                    : device.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(devices);
        }

        /// <summary>Yetkili kullanıcıya belirtilen sağlık cihazının ayrıntılarını döndürür.</summary>
        [HttpGet("devices/{id:guid}")]
        public async Task<IActionResult> GetDevice(Guid id, CancellationToken ct)
        {
            var device = await db.IoTDevices.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
            if (device is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct))
                return NotFound();
            return Ok(device);
        }

        /// <summary>Erişim yetkisi doğrulandıktan sonra hasta için yeni bir IoT sağlık cihazı kaydeder.</summary>
        [HttpPost("devices")]
        public async Task<IActionResult> CreateDevice(CreateIoTDeviceCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            return await Create(command, nameof(GetDevice), ct);
        }

        /// <summary>Kullanıcının yetkili olduğu hastalara ait sağlık ölçümlerini listeler.</summary>
        [HttpGet("measurements")]
        public async Task<IActionResult> GetMeasurements(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var measurements = await db.HealthMeasurements.AsNoTracking()
                .Where(measurement => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == measurement.PatientId)
                    : measurement.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(measurements);
        }

        /// <summary>Yetkili kullanıcıya belirtilen sağlık ölçümünü döndürür.</summary>
        [HttpGet("measurements/{id:guid}")]
        public async Task<IActionResult> GetMeasurement(Guid id, CancellationToken ct)
        {
            var measurement = await db.HealthMeasurements.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
            if (measurement is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, measurement.PatientId, identity, ct))
                return NotFound();
            return Ok(measurement);
        }

        /// <summary>Erişim yetkisi doğrulanmış hasta için yeni bir sağlık ölçümü kaydeder.</summary>
        [HttpPost("measurements")]
        public async Task<IActionResult> CreateMeasurement(CreateHealthMeasurementCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            return await Create(command, nameof(GetMeasurement), ct);
        }

        /// <summary>Giriş yapan doktorun yazdığı veya hastanın kendisine ait reçeteleri listeler.</summary>
        [HttpGet("prescriptions")]
        public async Task<IActionResult> GetPrescriptions(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var prescriptions = await db.Prescriptions.AsNoTracking()
                .Where(item => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? item.DoctorId == identity.UserId && db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId)
                    : item.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(prescriptions);
        }

        /// <summary>Yetkili hastaya veya reçeteyi yazan doktora reçete ayrıntılarını döndürür.</summary>
        [HttpGet("prescriptions/{id:guid}")]
        public async Task<IActionResult> GetPrescription(Guid id, CancellationToken ct)
        {
            var item = await db.Prescriptions.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
            if (item is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct) ||
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor && item.DoctorId != identity.UserId))
                return NotFound();
            return Ok(item);
        }

        /// <summary>Doktorun erişim yetkisi bulunan hasta için reçete oluşturmasını sağlar.</summary>
        [HttpPost("prescriptions")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> CreatePrescription(CreatePrescriptionCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) || command.DoctorId != identity.UserId ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            var result = await sender.Send(command, ct);
            if (result.IsFailure)
                return BadRequest(result.Error);
            await NotifyPatientOfRecordAsync(command.PatientId, command.DoctorId, NotificationType.PrescriptionIssued,
                "Yeni reçete", "Doktorunuz hesabınıza yeni bir reçete ekledi.", ct);
            return CreatedAtAction(nameof(GetPrescription), new { id = result.Value }, result.Value);
        }

        /// <summary>Giriş yapan doktorun veya hastanın erişebildiği tıbbi raporları listeler.</summary>
        [HttpGet("reports")]
        public async Task<IActionResult> GetReports(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var reports = await db.MedicalReports.AsNoTracking()
                .Where(item => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? item.DoctorId == identity.UserId && db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId)
                    : item.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(reports);
        }

        /// <summary>Yetkili kullanıcıya belirtilen tıbbi raporun içeriğini döndürür.</summary>
        [HttpGet("reports/{id:guid}")]
        public async Task<IActionResult> GetReport(Guid id, CancellationToken ct)
        {
            var item = await db.MedicalReports.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
            if (item is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct) ||
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor && item.DoctorId != identity.UserId))
                return NotFound();
            return Ok(item);
        }

        /// <summary>Doktorun yetkili olduğu hasta için yeni tıbbi rapor oluşturmasını sağlar.</summary>
        [HttpPost("reports")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> CreateReport(CreateMedicalReportCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) || command.DoctorId != identity.UserId ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            var result = await sender.Send(command, ct);
            if (result.IsFailure)
                return BadRequest(result.Error);
            await NotifyPatientOfRecordAsync(command.PatientId, command.DoctorId, NotificationType.ReportIssued,
                "Yeni tıbbi rapor", "Doktorunuz hesabınıza yeni bir tıbbi rapor ekledi.", ct);
            return CreatedAtAction(nameof(GetReport), new { id = result.Value }, result.Value);
        }

        /// <summary>Giriş yapan doktorun veya hastanın erişebildiği yapay zekâ analizlerini listeler.</summary>
        [HttpGet("analyses")]
        public async Task<IActionResult> GetAnalyses(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var analyses = await db.AiAnalyses.AsNoTracking()
                .Where(item => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId)
                    : item.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(analyses);
        }

        /// <summary>Yetkili kullanıcıya belirtilen yapay zekâ analizinin sonucunu döndürür.</summary>
        [HttpGet("analyses/{id:guid}")]
        public async Task<IActionResult> GetAnalysis(Guid id, CancellationToken ct)
        {
            var item = await db.AiAnalyses.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
            if (item is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                return NotFound();
            return Ok(item);
        }

        /// <summary>Doktorun hasta için hazır bir yapay zekâ analiz kaydı oluşturmasını sağlar.</summary>
        [HttpPost("analyses")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> CreateAnalysis(CreateAiAnalysisCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            return await Create(command, nameof(GetAnalysis), ct);
        }

        /// <summary>Ölçüm geçmişini hastanın kendi önceki verileriyle karşılaştıran, tanı koymayan AI dikkat analizi üretir.</summary>
        /// <remarks>Hasta kendi kaydı için veya yetkili doktor analiz isteyebilir. Sonuç yalnızca sağlık profesyoneli incelemesi içindir; otomatik alarm, tedavi ya da ambulans sevki başlatmaz.</remarks>
        [HttpPost("analyses/early-warning")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> GenerateEarlyWarning(EarlyWarningAnalysisRequest request, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
                return NotFound();

            if (request.ConsultationId is Guid consultationId &&
                !await db.TelemedicineConsultations.AsNoTracking().AnyAsync(consultation =>
                    consultation.Id == consultationId && consultation.PatientId == request.PatientId &&
                    (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient || consultation.DoctorId == identity.UserId), ct))
                return NotFound();

            var result = await sender.Send(
                new GenerateAiAnalysisCommand(request.PatientId, request.ConsultationId, AnalysisType.RiskDetection), ct);
            if (result.IsSuccess)
            {
                var analysis = await db.AiAnalyses.AsNoTracking()
                    .FirstAsync(item => item.Id == result.Value, ct);
                return CreatedAtAction(nameof(GetAnalysis), new { id = result.Value }, new
                {
                    Analysis = analysis,
                    Disclaimer = "AI tarafından oluşturulan, tanı koymayan bir dikkat göstergesidir; acil çağrı veya tedavi başlatmaz. Sağlık profesyoneli değerlendirmelidir."
                });
            }

            return result.Error.Code switch
            {
                "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                _ => BadRequest(result.Error)
            };
        }

        /// <summary>Ölçüm ve izinli sağlık kayıtlarından kaynaklı bir klinik devir özeti oluşturur.</summary>
        /// <remarks>Tanı veya tedavi önermez; yalnızca yetkili sağlık çalışanı değerlendirmesi içindir.</remarks>
        [HttpPost("analyses/clinical-handover")]
        public Task<IActionResult> GenerateClinicalHandover(ContextualAiAnalysisRequest request, CancellationToken ct) =>
            GenerateContextualAnalysisAsync(request, AnalysisType.ClinicalHandover, ct);

        /// <summary>Hastanın kayıtlı ölçümlerini sade ve teknik olmayan bir dille açıklar.</summary>
        [HttpPost("analyses/plain-language")]
        public Task<IActionResult> ExplainHealthRecords(ContextualAiAnalysisRequest request, CancellationToken ct) =>
            GenerateContextualAnalysisAsync(request, AnalysisType.PlainLanguageExplanation, ct);

        /// <summary>Görüşme notları, mesajlar ve acil durum kayıtlarında açıkça belirtilen semptomları zaman sırasıyla özetler.</summary>
        [HttpPost("analyses/symptom-timeline")]
        public Task<IActionResult> GenerateSymptomTimeline(ContextualAiAnalysisRequest request, CancellationToken ct) =>
            GenerateContextualAnalysisAsync(request, AnalysisType.SymptomTimeline, ct);

        /// <summary>Mevcut hasta kayıtlarına dayanarak sağlık profesyoneline sorulabilecek görüşme soruları hazırlar.</summary>
        [HttpPost("analyses/visit-questions")]
        public Task<IActionResult> PrepareVisitQuestions(ContextualAiAnalysisRequest request, CancellationToken ct) =>
            GenerateContextualAnalysisAsync(request, AnalysisType.VisitQuestionPreparation, ct);

        /// <summary>Hastanın orijinal deyimsel ifadesini korur ve yalnızca belirsiz olası anlamlarla netleştirme soruları sunar.</summary>
        [HttpPost("analyses/cultural-symptom-interpretation")]
        public Task<IActionResult> InterpretCulturalSymptom(CulturalSymptomInterpretationRequest request, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(request.OriginalPhrase) || request.OriginalPhrase.Length > 1000)
                return Task.FromResult<IActionResult>(BadRequest("İfade boş olmamalı ve 1000 karakteri aşmamalıdır."));

            return GenerateContextualAnalysisAsync(
                new ContextualAiAnalysisRequest(request.PatientId, request.ConsultationId),
                AnalysisType.CulturalSymptomInterpretation,
                ct,
                LimitContextText(request.OriginalPhrase, 1000));
        }

        /// <summary>Hastanın belirttiği şikâyetlerden olası branşları tanı veya aciliyet kararı vermeden listeler.</summary>
        [HttpPost("analyses/specialty-suggestions")]
        public Task<IActionResult> SuggestSpecialties(SpecialtySuggestionRequest request, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(request.Symptoms) || request.Symptoms.Length > 3000)
                return Task.FromResult<IActionResult>(BadRequest("Belirtiler boş olmamalı ve 3000 karakteri aşmamalıdır."));

            return GenerateContextualAnalysisAsync(
                new ContextualAiAnalysisRequest(request.PatientId, request.ConsultationId),
                AnalysisType.SpecialtyRoutingSuggestion,
                ct,
                LimitContextText(request.Symptoms, 3000));
        }

        /// <summary>Yaklaşan görüşme öncesinde hastanın kayıtlarından doktor incelemesine sunulacak SOAP taslağı oluşturur.</summary>
        /// <remarks>Taslak yalnızca doktora gösterilir; tanı veya tedavi önerisi değildir ve doktor onayı olmadan tıbbi kayda dönüşmez.</remarks>
        [HttpPost("analyses/pre-consultation-summary")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> GeneratePreConsultationSummary(ContextualAiAnalysisRequest request, CancellationToken ct)
        {
            if (request.ConsultationId is not Guid consultationId ||
                !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                identity.Role != MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor)
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Görüşme bilgisi gerekli",
                    Detail = "SOAP özeti için yaklaşan görüşmenin kimliği gereklidir."
                });

            var consultation = await db.TelemedicineConsultations.AsNoTracking()
                .FirstOrDefaultAsync(item => item.Id == consultationId && item.PatientId == request.PatientId &&
                    item.DoctorId == identity.UserId, ct);
            if (consultation is null)
                return NotFound();
            if (consultation.Status != ConsultationStatus.Scheduled || consultation.ScheduledAt < DateTime.UtcNow)
                return Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Görüşme özeti oluşturulamadı",
                    Detail = "Ön görüşme özeti yalnızca zamanı gelmemiş, planlanmış görüşmeler için oluşturulabilir."
                });

            return await GenerateContextualAnalysisAsync(request, AnalysisType.SoapPreConsultationSummary, ct);
        }

        private async Task<IActionResult> GenerateContextualAnalysisAsync(
            ContextualAiAnalysisRequest request,
            AnalysisType analysisType,
            CancellationToken ct,
            string? reportedSymptoms = null)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
                return NotFound();

            if (request.ConsultationId is Guid consultationId &&
                !await db.TelemedicineConsultations.AsNoTracking().AnyAsync(consultation =>
                    consultation.Id == consultationId && consultation.PatientId == request.PatientId &&
                    (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient || consultation.DoctorId == identity.UserId), ct))
                return NotFound();

            var patient = analysisType is not (AnalysisType.SpecialtyRoutingSuggestion or AnalysisType.CulturalSymptomInterpretation)
                ? await db.Patients.AsNoTracking()
                    .Where(item => item.Id == request.PatientId)
                    .Select(item => new
                    {
                        item.EmergencyProfileSharingEnabled,
                        item.EmergencyAllergies,
                        item.EmergencyMedications,
                        item.EmergencyConditions
                    })
                    .FirstOrDefaultAsync(ct)
                : null;

            var mayReadEmergencyProfile = patient is not null &&
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient || patient.EmergencyProfileSharingEnabled);
            var profileContext = mayReadEmergencyProfile
                ? new
                {
                    allergies = LimitContextText(patient!.EmergencyAllergies, 1000),
                    medications = LimitContextText(patient.EmergencyMedications, 1000),
                    conditions = LimitContextText(patient.EmergencyConditions, 1000)
                }
                : null;

            var consultationsQuery = db.TelemedicineConsultations.AsNoTracking()
                .Where(item => item.PatientId == request.PatientId);
            if (request.ConsultationId is Guid selectedConsultationId)
                consultationsQuery = consultationsQuery.Where(item => item.Id == selectedConsultationId);

            var consultationRecords = analysisType is AnalysisType.ClinicalHandover or AnalysisType.SymptomTimeline or AnalysisType.VisitQuestionPreparation or AnalysisType.SoapPreConsultationSummary
                ? await consultationsQuery.OrderByDescending(item => item.ScheduledAt).Take(6)
                    .Select(item => new
                    {
                        item.Id,
                        item.ScheduledAt,
                        item.StartedAt,
                        item.EndedAt,
                        item.Status,
                        item.Notes
                    }).ToListAsync(ct)
                : [];

            var consultationIds = consultationRecords.Select(item => item.Id).ToArray();
            var consultationNotes = consultationRecords.Select(item => new
            {
                source = $"consultation:{item.Id}",
                item.ScheduledAt,
                item.StartedAt,
                item.EndedAt,
                item.Status,
                notes = LimitContextText(item.Notes, 1000)
            }).ToArray();

            var emergencyEvents = analysisType is AnalysisType.ClinicalHandover or AnalysisType.SymptomTimeline or AnalysisType.VisitQuestionPreparation or AnalysisType.SoapPreConsultationSummary
                ? await db.EmergencyIncidentEvents.AsNoTracking()
                    .Where(item => db.EmergencyIncidents.Any(incident =>
                        incident.Id == item.IncidentId && incident.PatientId == request.PatientId))
                    .OrderByDescending(item => item.CreatedAt)
                    .Take(20)
                    .Select(item => new
                    {
                        item.IncidentId,
                        item.Type,
                        item.ActorRole,
                        item.CreatedAt,
                        item.Details
                    }).ToListAsync(ct)
                : [];

            var messages = consultationIds.Length > 0 && analysisType is AnalysisType.ClinicalHandover or AnalysisType.SymptomTimeline or AnalysisType.VisitQuestionPreparation or AnalysisType.SoapPreConsultationSummary
                ? await db.ChatMessages.AsNoTracking()
                    .Where(item => consultationIds.Contains(item.ConsultationId))
                    .OrderByDescending(item => item.SentAt)
                    .Take(20)
                    .Select(item => new
                    {
                        item.ConsultationId,
                        item.SenderRole,
                        item.SentAt,
                        item.Message
                    }).ToListAsync(ct)
                : [];

            var medicalReports = analysisType == AnalysisType.SoapPreConsultationSummary
                ? await db.MedicalReports.AsNoTracking()
                    .Where(item => item.PatientId == request.PatientId)
                    .OrderByDescending(item => item.IssuedAt)
                    .Take(10)
                    .Select(item => new
                    {
                        item.Id,
                        item.Title,
                        item.IssuedAt,
                        content = LimitContextText(item.Content, 1200)
                    }).ToListAsync(ct)
                : [];

            var prescriptions = analysisType == AnalysisType.SoapPreConsultationSummary
                ? await db.Prescriptions.AsNoTracking()
                    .Where(item => item.PatientId == request.PatientId)
                    .OrderByDescending(item => item.IssuedAt)
                    .Take(10)
                    .Select(item => new
                    {
                        item.Id,
                        item.MedicationName,
                        item.Dosage,
                        instructions = LimitContextText(item.Instructions, 500),
                        item.IssuedAt,
                        item.ExpiresAt
                    }).ToListAsync(ct)
                : [];

            var patientSymptoms = analysisType == AnalysisType.SoapPreConsultationSummary
                ? await db.PatientSymptomEntries.AsNoTracking()
                    .Where(item => item.PatientId == request.PatientId && item.ReportedAtUtc >= DateTime.UtcNow.AddDays(-90))
                    .OrderByDescending(item => item.ReportedAtUtc).Take(20).ToListAsync(ct)
                : [];
            var symptomIds = patientSymptoms.Select(item => item.Id).ToArray();
            var episodeProfiles = symptomIds.Length > 0
                ? await db.PatientSymptomEpisodeProfiles.AsNoTracking()
                    .Where(item => item.PatientId == request.PatientId && symptomIds.Contains(item.PatientSymptomEntryId))
                    .ToListAsync(ct)
                : [];
            var episodeProfilesBySymptom = episodeProfiles.ToDictionary(item => item.PatientSymptomEntryId);
            var patientAgenda = analysisType == AnalysisType.SoapPreConsultationSummary && request.ConsultationId is Guid agendaConsultationId
                ? await db.PatientConsultationAgendaItems.AsNoTracking()
                    .Where(item => item.ConsultationId == agendaConsultationId && item.PatientId == request.PatientId)
                    .OrderBy(item => item.Status).ThenByDescending(item => item.Priority).ThenBy(item => item.CreatedAt)
                    .Take(30).ToListAsync(ct)
                : [];
            var patientSymptomContext = patientSymptoms.Select(item => new
            {
                source = $"patient-symptom:{item.Id}",
                item.Symptom,
                item.Severity,
                item.ReportedAtUtc,
                notes = LimitContextText(item.Notes, 500),
                episodeProfile = episodeProfilesBySymptom.TryGetValue(item.Id, out var profile)
                    ? new
                    {
                        profile.OnsetAtUtc,
                        profile.DurationMinutes,
                        profile.BodyLocation,
                        profile.PatientReportedTrigger,
                        profile.PatientReportedRelief,
                        profile.AssociatedSymptoms,
                        profile.ActivityImpact
                    }
                    : null
            }).ToArray();
            var patientAgendaContext = patientAgenda.Select(item => new
            {
                source = $"patient-agenda:{item.Id}",
                item.Text,
                item.Category,
                item.Priority,
                item.Status,
                item.ClinicianNote
            }).ToArray();
            var hasPatientReportedContext = patientSymptoms.Count > 0 || patientAgenda.Count > 0;
            var hasMeasurements = analysisType is not (AnalysisType.SpecialtyRoutingSuggestion or AnalysisType.CulturalSymptomInterpretation) &&
                await db.HealthMeasurements.AsNoTracking().AnyAsync(item => item.PatientId == request.PatientId, ct);
            var hasEmergencyProfile = profileContext is not null &&
                (profileContext.allergies is not null || profileContext.medications is not null || profileContext.conditions is not null);
            if (!hasMeasurements && !hasEmergencyProfile && !hasPatientReportedContext && consultationNotes.All(item => item.notes is null) && emergencyEvents.Count == 0 && messages.Count == 0 && medicalReports.Count == 0 && prescriptions.Count == 0 && string.IsNullOrWhiteSpace(reportedSymptoms))
                return BadRequest("AI analizi için hastaya ait kayıtlı sağlık verisi bulunamadı.");

            var additionalContext = JsonSerializer.Serialize(new
            {
                patientReportedSymptoms = LimitContextText(reportedSymptoms, 3000),
                patientSymptomJournal = patientSymptomContext,
                patientAgenda = patientAgendaContext,
                emergencyProfile = profileContext,
                consultationNotes,
                medicalReports,
                prescriptions,
                emergencyEvents = emergencyEvents.Select(item => new
                {
                    source = $"emergency-event:{item.IncidentId}",
                    item.Type,
                    item.ActorRole,
                    item.CreatedAt,
                    details = LimitContextText(item.Details, 500)
                }),
                consultationMessages = messages.Select(item => new
                {
                    source = $"consultation:{item.ConsultationId}",
                    item.SenderRole,
                    item.SentAt,
                    message = LimitContextText(item.Message, 1000)
                })
            }, new JsonSerializerOptions(JsonSerializerDefaults.Web));

            var result = await sender.Send(
                new GenerateAiAnalysisCommand(request.PatientId, request.ConsultationId, analysisType, additionalContext), ct);
            if (result.IsFailure)
                return result.Error.Code switch
                {
                    "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                    "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                    _ => BadRequest(result.Error)
                };

            var analysis = await db.AiAnalyses.AsNoTracking().FirstAsync(item => item.Id == result.Value, ct);
            return CreatedAtAction(nameof(GetAnalysis), new { id = result.Value }, new
            {
                Analysis = analysis,
                Disclaimer = "AI tarafından oluşturulan bilgilendirme/özet taslağıdır; tanı veya tedavi önerisi değildir. Sağlık profesyoneli değerlendirmelidir."
            });
        }

        private static string? LimitContextText(string? value, int maxLength) =>
            string.IsNullOrWhiteSpace(value) ? null : value.Length <= maxLength ? value : value[..maxLength];

        /// <summary>Doktorun hastanın ölçümlerinden seçtiği türde Ollama yapay zekâ analizi üretip kaydeder.</summary>
        [HttpPost("analyses/generate")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> GenerateAnalysis(GenerateAiAnalysisRequest request, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(request.Type) ||
                !Enum.TryParse<AnalysisType>(request.Type, true, out var analysisType) ||
                !Enum.IsDefined(analysisType))
                return BadRequest("Analysis type is invalid.");

            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
                return NotFound();

            if (request.ConsultationId is Guid consultationId &&
                !await db.TelemedicineConsultations.AsNoTracking().AnyAsync(consultation =>
                    consultation.Id == consultationId && consultation.PatientId == request.PatientId &&
                    consultation.DoctorId == identity.UserId, ct))
                return NotFound();

            var command = new GenerateAiAnalysisCommand(request.PatientId, request.ConsultationId, analysisType);
            var result = await sender.Send(command, ct);
            if (result.IsSuccess)
                return CreatedAtAction(nameof(GetAnalysis), new { id = result.Value }, result.Value);

            return result.Error.Code switch
            {
                "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                _ => BadRequest(result.Error)
            };
        }

        /// <summary>Giriş yapan kullanıcının yetkili olduğu bildirimleri listeler.</summary>
        [HttpGet("notifications")]
        public async Task<IActionResult> GetNotifications(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var notifications = await db.Notifications.AsNoTracking()
                .Where(item => identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                    ? item.DoctorId == identity.UserId && db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId)
                    : item.PatientId == identity.UserId)
                .ToListAsync(ct);
            return Ok(notifications);
        }

        /// <summary>Yetkili kullanıcıya belirtilen bildirimin ayrıntılarını döndürür.</summary>
        [HttpGet("notifications/{id:guid}")]
        public async Task<IActionResult> GetNotification(Guid id, CancellationToken ct)
        {
            var item = await db.Notifications.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
            if (item is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct) ||
                (identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor && item.DoctorId != identity.UserId))
                return NotFound();
            return Ok(item);
        }

        /// <summary>Doktorun yetkili olduğu hasta için yeni bildirim oluşturmasını sağlar.</summary>
        [HttpPost("notifications")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> CreateNotification(CreateNotificationCommand command, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) || command.DoctorId != identity.UserId ||
                !await ConsultationAccess.CanAccessPatientAsync(db, command.PatientId, identity, ct))
                return NotFound();
            var result = await sender.Send(command, ct);
            if (result.IsFailure)
                return BadRequest(result.Error);
            var notification = await db.Notifications.FirstOrDefaultAsync(item => item.Id == result.Value, ct);
            if (notification is not null)
                await notificationDeliveryService.SendPatientNotificationAsync(notification, ct);
            return CreatedAtAction(nameof(GetNotification), new { id = result.Value }, result.Value);
        }

        /// <summary>Görüşme katılımcısına mesaj geçmişini tarih, gönderen rolü ve sayfalama filtreleriyle listeler.</summary>
        [HttpGet("chat-messages")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> GetChatMessages(
            [FromQuery] Guid consultationId,
            [FromQuery] ConsultationParticipantRole? senderRole,
            [FromQuery] DateTimeOffset? sentAfter,
            [FromQuery] DateTimeOffset? sentBefore,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50,
            CancellationToken ct = default)
        {
            if (consultationId == Guid.Empty || page < 1 || pageSize is < 1 or > 100 ||
                page > int.MaxValue / pageSize ||
                (sentAfter.HasValue && sentBefore.HasValue && sentAfter > sentBefore))
            {
                return BadRequest("Consultation, date range, or pagination parameters are invalid.");
            }

            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.IsParticipantAsync(db, consultationId, identity, ct))
            {
                return NotFound();
            }

            var query = db.ChatMessages.AsNoTracking()
                .Where(message => message.ConsultationId == consultationId);
            if (senderRole.HasValue)
                query = query.Where(message => message.SenderRole == senderRole.Value);
            if (sentAfter.HasValue)
                query = query.Where(message => message.SentAt >= sentAfter.Value.UtcDateTime);
            if (sentBefore.HasValue)
                query = query.Where(message => message.SentAt <= sentBefore.Value.UtcDateTime);

            var totalCount = await query.CountAsync(ct);
            var items = await query
                .OrderBy(message => message.SentAt)
                .ThenBy(message => message.Id)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync(ct);

            return Ok(new ChatMessageHistoryPage(items, page, pageSize, totalCount));
        }

        /// <summary>İlgili görüşmenin katılımcısına tek bir sohbet mesajını döndürür.</summary>
        [HttpGet("chat-messages/{id:guid}")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> GetChatMessage(Guid id, CancellationToken ct)
        {
            var message = await db.ChatMessages.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
            if (message is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.IsParticipantAsync(db, message.ConsultationId, identity, ct))
            {
                return NotFound();
            }

            return Ok(message);
        }

        /// <summary>Görüşme katılımcısının yeni sohbet mesajı göndermesini sağlar; gönderen kimliği token'dan alınır.</summary>
        [HttpPost("chat-messages")]
        [Authorize(Policy = "DoctorOrPatient")]
        public async Task<IActionResult> CreateChatMessage(CreateChatMessageRequest request, CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
                !await ConsultationAccess.IsParticipantAsync(db, request.ConsultationId, identity, ct))
            {
                return NotFound();
            }

            var senderRole = identity.Role == MyProject.WebAPI.Contracts.ConsultationParticipantRole.Doctor
                ? MyProject.Domain.Entities.ConsultationParticipantRole.Doctor
                : MyProject.Domain.Entities.ConsultationParticipantRole.Patient;
            var command = new CreateChatMessageCommand(
                request.ConsultationId,
                identity.UserId.ToString(),
                senderRole,
                request.Message);
            var result = await sender.Send(command, ct);

            return result.IsSuccess
                ? CreatedAtAction(nameof(GetChatMessage), new { id = result.Value }, result.Value)
                : BadRequest(result.Error);
        }

        public sealed record CreateChatMessageRequest(Guid ConsultationId, string Message);
        public sealed record EarlyWarningAnalysisRequest(Guid PatientId, Guid? ConsultationId);
        public sealed record ContextualAiAnalysisRequest(Guid PatientId, Guid? ConsultationId);
        public sealed record SpecialtySuggestionRequest(Guid PatientId, Guid? ConsultationId, string Symptoms);
        public sealed record CulturalSymptomInterpretationRequest(Guid PatientId, Guid? ConsultationId, string OriginalPhrase);
        public sealed record GenerateAiAnalysisRequest(Guid PatientId, Guid? ConsultationId, string Type);
        public sealed record ChatMessageHistoryPage(
            IReadOnlyList<ChatMessage> Items,
            int Page,
            int PageSize,
            int TotalCount);

        private async Task<IActionResult> SendList<T>(IRequest<Result<T>> request, CancellationToken ct)
        {
            var result = await sender.Send(request, ct);
            return result.IsSuccess ? Ok(result.Value) : BadRequest(result.Error);
        }

        private async Task<IActionResult> SendOne<T>(IRequest<Result<T>> request, CancellationToken ct)
        {
            var result = await sender.Send(request, ct);
            return result.IsSuccess ? Ok(result.Value) : NotFound(result.Error);
        }

        private async Task NotifyPatientOfRecordAsync(
            Guid patientId,
            Guid doctorId,
            NotificationType type,
            string title,
            string message,
            CancellationToken ct)
        {
            var tenantId = await db.Patients.Where(item => item.Id == patientId)
                .Select(item => item.TenantId)
                .FirstOrDefaultAsync(ct);
            if (tenantId is null)
                throw new InvalidOperationException("The patient tenant could not be resolved after creating a medical record.");

            var notification = Notification.Create(patientId, type, title, message, doctorId);
            if (notification.IsFailure)
                throw new InvalidOperationException($"Could not create a medical record notification: {notification.Error.Description}");
            notification.Value.SetTenant(tenantId);
            db.Notifications.Add(notification.Value);
            await db.SaveChangesAsync(ct);
            await notificationDeliveryService.SendPatientNotificationAsync(notification.Value, ct);
        }

        private async Task<IActionResult> Create<TCommand>(TCommand command, string action, CancellationToken ct)
            where TCommand : IRequest<MyProject.Domain.Abstractions.Result<Guid>>
        {
            var result = await sender.Send(command, ct);
            return result.IsSuccess
                ? CreatedAtAction(action, new { id = result.Value }, result.Value)
                : BadRequest(result.Error);
        }
    }
}

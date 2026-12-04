using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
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
    public sealed class TeleCareController(ISender sender, AppDbContext db) : ControllerBase
    {
        /// <summary>Giriş yapan doktorun danışmanlık ilişkisi bulunan hastalarını listeler.</summary>
        [HttpGet("patients")]
        [Authorize(Policy = "Doctor")]
        public async Task<IActionResult> GetPatients(CancellationToken ct)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Forbid();

            var patients = await db.Patients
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
            return await Create(command, nameof(GetPrescription), ct);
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
            return await Create(command, nameof(GetReport), ct);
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

        /// <summary>Yetkili doktor için Ollama üzerinden analiz üretir ve sonucu yeni analiz kaydı olarak saklar.</summary>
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
            return await Create(command, nameof(GetNotification), ct);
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

using MediatR;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Domain.Abstractions;
using MyProject.Domain.Entities;

namespace MyProject.Infrastructure.Persistence
{
    public sealed class AppDbContext(
        DbContextOptions<AppDbContext> options,
        IPublisher publisher,
        ITenantService tenantService) : DbContext(options), IUnitOfWork
    {
        public DbSet<Product> Products => Set<Product>();
        public DbSet<UserAccount> UserAccounts => Set<UserAccount>();
        public DbSet<Patient> Patients => Set<Patient>();
        public DbSet<Doctor> Doctors => Set<Doctor>();
        public DbSet<TelemedicineConsultation> TelemedicineConsultations => Set<TelemedicineConsultation>();
        public DbSet<ConsultationWaitlistEntry> ConsultationWaitlistEntries => Set<ConsultationWaitlistEntry>();
        public DbSet<ConsultationReadinessChecklist> ConsultationReadinessChecklists => Set<ConsultationReadinessChecklist>();
        public DbSet<PatientConsultationAgendaItem> PatientConsultationAgendaItems => Set<PatientConsultationAgendaItem>();
        public DbSet<IoTDevice> IoTDevices => Set<IoTDevice>();
        public DbSet<HealthMeasurement> HealthMeasurements => Set<HealthMeasurement>();
        public DbSet<PatientSymptomEntry> PatientSymptomEntries => Set<PatientSymptomEntry>();
        public DbSet<PatientSymptomEpisodeProfile> PatientSymptomEpisodeProfiles => Set<PatientSymptomEpisodeProfile>();
        public DbSet<PatientCarePlan> PatientCarePlans => Set<PatientCarePlan>();
        public DbSet<PatientCarePlanGoal> PatientCarePlanGoals => Set<PatientCarePlanGoal>();
        public DbSet<PatientCarePlanReview> PatientCarePlanReviews => Set<PatientCarePlanReview>();
        public DbSet<MedicationAdherenceEntry> MedicationAdherenceEntries => Set<MedicationAdherenceEntry>();
        public DbSet<Prescription> Prescriptions => Set<Prescription>();
        public DbSet<MedicalReport> MedicalReports => Set<MedicalReport>();
        public DbSet<PatientReportPlainLanguageVersion> PatientReportPlainLanguageVersions => Set<PatientReportPlainLanguageVersion>();
        public DbSet<AiAnalysis> AiAnalyses => Set<AiAnalysis>();
        public DbSet<Notification> Notifications => Set<Notification>();
        public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
        public DbSet<EmergencyIncident> EmergencyIncidents => Set<EmergencyIncident>();
        public DbSet<EmergencyIncidentEvent> EmergencyIncidentEvents => Set<EmergencyIncidentEvent>();
        public DbSet<EmergencyLocationSnapshot> EmergencyLocationSnapshots => Set<EmergencyLocationSnapshot>();
        public DbSet<Ambulance> Ambulances => Set<Ambulance>();
        public DbSet<CareConference> CareConferences => Set<CareConference>();
        public DbSet<CareConferenceParticipant> CareConferenceParticipants => Set<CareConferenceParticipant>();
        public DbSet<CareConferenceNote> CareConferenceNotes => Set<CareConferenceNote>();
        public DbSet<CareConferenceDecision> CareConferenceDecisions => Set<CareConferenceDecision>();
        public DbSet<CareActionItem> CareActionItems => Set<CareActionItem>();
        public DbSet<DicomStudy> DicomStudies => Set<DicomStudy>();
        public DbSet<RadiologyOrder> RadiologyOrders => Set<RadiologyOrder>();
        public DbSet<RadiologyReport> RadiologyReports => Set<RadiologyReport>();
        public DbSet<CriticalRadiologyResult> CriticalRadiologyResults => Set<CriticalRadiologyResult>();
        public DbSet<PrivacyRequest> PrivacyRequests => Set<PrivacyRequest>();
        public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
        public DbSet<Subscription> Subscriptions => Set<Subscription>();
        public DbSet<PersonalityAssessment> PersonalityAssessments => Set<PersonalityAssessment>();
        public DbSet<SmartProfileSnapshot> SmartProfileSnapshots => Set<SmartProfileSnapshot>();

        public DbSet<Tenant> Tenants => Set<Tenant>();

        public string? CurrentTenantId => tenantService.GetCurrentTenantId();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

            modelBuilder.Entity<Tenant>(tenant =>
            {
                tenant.HasQueryFilter(entity => !entity.IsDeleted);
                tenant.Property(entity => entity.Slug).HasMaxLength(40).IsRequired();
                tenant.Property(entity => entity.Name).HasMaxLength(200).IsRequired();
                tenant.Property(entity => entity.PlanCode).HasMaxLength(20).IsRequired();
                tenant.Property(entity => entity.PrimaryColor).HasMaxLength(7);
                tenant.Property(entity => entity.LogoUrl).HasMaxLength(500);
                tenant.Property(entity => entity.RegistrationKey).HasMaxLength(40).IsRequired();
                tenant.HasIndex(entity => entity.Slug).IsUnique();
            });
            modelBuilder.Entity<Product>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<UserAccount>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<Patient>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<Doctor>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<TelemedicineConsultation>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<ConsultationWaitlistEntry>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<ConsultationReadinessChecklist>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientConsultationAgendaItem>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<IoTDevice>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<HealthMeasurement>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientSymptomEntry>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientSymptomEpisodeProfile>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientCarePlan>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientCarePlanGoal>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientCarePlanReview>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<MedicationAdherenceEntry>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<Prescription>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<MedicalReport>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PatientReportPlainLanguageVersion>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<AiAnalysis>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<Notification>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<ChatMessage>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<EmergencyIncident>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<EmergencyIncidentEvent>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<EmergencyLocationSnapshot>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<Ambulance>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CareConference>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CareConferenceParticipant>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CareConferenceNote>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CareConferenceDecision>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CareActionItem>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<DicomStudy>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<RadiologyOrder>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<RadiologyReport>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<CriticalRadiologyResult>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PrivacyRequest>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<SubscriptionPlan>().HasQueryFilter(entity => !entity.IsDeleted);
            modelBuilder.Entity<Subscription>().HasQueryFilter(entity => !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<PersonalityAssessment>().HasQueryFilter(entity =>
                !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);
            modelBuilder.Entity<SmartProfileSnapshot>().HasQueryFilter(entity =>
                !entity.IsDeleted && CurrentTenantId != null && entity.TenantId == CurrentTenantId);

            ConfigureTeleCareEntities(modelBuilder);

            base.OnModelCreating(modelBuilder);
        }

        private static void ConfigureTeleCareEntities(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<UserAccount>(entity =>
            {
                entity.ToTable("UserAccounts");
                entity.Property(item => item.Email).HasMaxLength(320).IsRequired();
                entity.Property(item => item.NormalizedEmail).HasMaxLength(320).IsRequired();
                entity.Property(item => item.FirstName).HasMaxLength(100).IsRequired();
                entity.Property(item => item.LastName).HasMaxLength(100).IsRequired();
                entity.Property(item => item.Role).HasMaxLength(20).IsRequired();
                entity.Property(item => item.PasswordHash).HasMaxLength(512).IsRequired();
                entity.Property(item => item.TenantId).HasMaxLength(100).IsRequired();
                entity.HasIndex(item => new { item.TenantId, item.NormalizedEmail })
                    .IsUnique()
                    .HasFilter("[IsDeleted] = 0");
            });

            modelBuilder.Entity<PersonalityAssessment>(entity =>
            {
                entity.ToTable("PersonalityAssessments");
                entity.Property(item => item.TenantId).HasMaxLength(100).IsRequired();
                entity.Property(item => item.AnswersJson).IsRequired();
                entity.Property(item => item.ScoresJson).IsRequired();
                entity.HasIndex(item => new { item.TenantId, item.UserId, item.CompletedAtUtc });
            });

            modelBuilder.Entity<SmartProfileSnapshot>(entity =>
            {
                entity.ToTable("SmartProfileSnapshots");
                entity.Property(item => item.TenantId).HasMaxLength(100).IsRequired();
                entity.Property(item => item.OcrFieldsJson).IsRequired();
                entity.Property(item => item.EmotionLabel).HasMaxLength(40);
                entity.Property(item => item.CarbonFootprintKg).HasPrecision(12, 3);
                entity.Property(item => item.EmotionScore).HasPrecision(5, 4);
                entity.Property(item => item.IdentityImageEncrypted).HasColumnType("varbinary(max)");
                entity.Property(item => item.IdentityImageContentType).HasMaxLength(32);
                entity.Property(item => item.BiometricImageEncrypted).HasColumnType("varbinary(max)");
                entity.Property(item => item.BiometricImageContentType).HasMaxLength(32);
                entity.HasIndex(item => new { item.TenantId, item.UserId, item.CreatedAt });
                entity.HasIndex(item => item.ImagesExpireAtUtc);
            });

            modelBuilder.Entity<Patient>(entity =>
            {
                entity.ToTable("Patients");
                entity.Property(p => p.FirstName).HasMaxLength(100).IsRequired();
                entity.Property(p => p.LastName).HasMaxLength(100).IsRequired();
                entity.Property(p => p.Email).HasMaxLength(320);
                entity.Property(p => p.PhoneNumber).HasMaxLength(30);
                entity.Property(p => p.EmailNotificationsEnabled).HasDefaultValue(false);
                entity.Property(p => p.SmsNotificationsEnabled).HasDefaultValue(false);
                entity.Property(p => p.EmergencyAllergies).HasMaxLength(2000);
                entity.Property(p => p.EmergencyMedications).HasMaxLength(2000);
                entity.Property(p => p.EmergencyConditions).HasMaxLength(2000);
                entity.Property(p => p.EmergencyContactName).HasMaxLength(200);
                entity.Property(p => p.EmergencyContactPhone).HasMaxLength(30);
            });

            modelBuilder.Entity<Doctor>(entity =>
            {
                entity.ToTable("Doctors");
                entity.Property(p => p.FirstName).HasMaxLength(100).IsRequired();
                entity.Property(p => p.LastName).HasMaxLength(100).IsRequired();
                entity.Property(p => p.Specialization).HasMaxLength(150).IsRequired();
                entity.Property(p => p.LicenseNumber).HasMaxLength(100).IsRequired();
                entity.HasIndex(p => p.LicenseNumber).IsUnique().HasFilter("[IsDeleted] = 0");
            });

            modelBuilder.Entity<TelemedicineConsultation>(entity =>
            {
                entity.ToTable("TelemedicineConsultations");
                entity.Property(p => p.Status).HasConversion<string>().HasMaxLength(30);
                entity.Property(p => p.Notes).HasMaxLength(4000);
                entity.Property(p => p.CancellationReason).HasMaxLength(500);
                entity.HasIndex(p => new { p.PatientId, p.ScheduledAt });
                entity.HasIndex(p => new { p.DoctorId, p.ScheduledAt, p.Status });
            });

            modelBuilder.Entity<ConsultationWaitlistEntry>(entity =>
            {
                entity.ToTable("ConsultationWaitlistEntries");
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.DoctorId, item.Status, item.AvailableFromUtc, item.AvailableUntilUtc });
                entity.HasIndex(item => new { item.PatientId, item.Status });
            });

            modelBuilder.Entity<ConsultationReadinessChecklist>(entity =>
            {
                entity.ToTable("ConsultationReadinessChecklists");
                entity.HasIndex(item => new { item.ConsultationId, item.ReviewedAtUtc });
                entity.HasIndex(item => new { item.DoctorId, item.ConsultationId });
            });

            modelBuilder.Entity<PatientConsultationAgendaItem>(entity =>
            {
                entity.ToTable("PatientConsultationAgendaItems");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Text).HasMaxLength(500).IsRequired();
                entity.Property(item => item.Category).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.Priority).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.ClinicianNote).HasMaxLength(1000);
                entity.HasIndex(item => new { item.TenantId, item.ConsultationId, item.Status, item.CreatedAt });
                entity.HasOne<TelemedicineConsultation>().WithMany()
                    .HasForeignKey(item => item.ConsultationId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<IoTDevice>(entity =>
            {
                entity.ToTable("IoTDevices");
                entity.Property(p => p.Name).HasMaxLength(150).IsRequired();
                entity.Property(p => p.SerialNumber).HasMaxLength(150).IsRequired();
                entity.Property(p => p.Type).HasConversion<string>().HasMaxLength(40);
                entity.HasIndex(p => p.SerialNumber).IsUnique().HasFilter("[IsDeleted] = 0");
            });

            modelBuilder.Entity<HealthMeasurement>(entity =>
            {
                entity.ToTable("HealthMeasurements");
                entity.Property(p => p.Type).HasConversion<string>().HasMaxLength(40);
                entity.Property(p => p.Unit).HasMaxLength(30).IsRequired();
                entity.Property(p => p.Value).HasPrecision(18, 4);
                entity.HasIndex(p => new { p.PatientId, p.MeasuredAt });
            });

            modelBuilder.Entity<PatientSymptomEntry>(entity =>
            {
                entity.ToTable("PatientSymptomEntries");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Symptom).HasMaxLength(120).IsRequired();
                entity.Property(item => item.Notes).HasMaxLength(2000);
                entity.HasIndex(item => new { item.TenantId, item.PatientId, item.ReportedAtUtc });
            });

            modelBuilder.Entity<PatientSymptomEpisodeProfile>(entity =>
            {
                entity.ToTable("PatientSymptomEpisodeProfiles");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.BodyLocation).HasMaxLength(120);
                entity.Property(item => item.PatientReportedTrigger).HasMaxLength(300);
                entity.Property(item => item.PatientReportedRelief).HasMaxLength(300);
                entity.Property(item => item.AssociatedSymptoms).HasMaxLength(1000);
                entity.Property(item => item.ActivityImpact).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.TenantId, item.PatientId, item.PatientSymptomEntryId }).IsUnique()
                    .HasFilter("[IsDeleted] = 0");
                entity.HasOne<PatientSymptomEntry>().WithMany()
                    .HasForeignKey(item => item.PatientSymptomEntryId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<PatientCarePlan>(entity =>
            {
                entity.ToTable("PatientCarePlans");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Title).HasMaxLength(160).IsRequired();
                entity.Property(item => item.Summary).HasMaxLength(4000);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.TenantId, item.PatientId, item.Status, item.StartsAtUtc });
            });

            modelBuilder.Entity<PatientCarePlanGoal>(entity =>
            {
                entity.ToTable("PatientCarePlanGoals");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Title).HasMaxLength(160).IsRequired();
                entity.Property(item => item.Description).HasMaxLength(2000);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.TenantId, item.CarePlanId, item.Status, item.DueAtUtc });
                entity.HasOne<PatientCarePlan>().WithMany().HasForeignKey(item => item.CarePlanId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<PatientCarePlanReview>(entity =>
            {
                entity.ToTable("PatientCarePlanReviews");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Notes).HasMaxLength(4000).IsRequired();
                entity.HasIndex(item => new { item.TenantId, item.CarePlanId, item.ReviewedAtUtc });
                entity.HasOne<PatientCarePlan>().WithMany().HasForeignKey(item => item.CarePlanId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<MedicationAdherenceEntry>(entity =>
            {
                entity.ToTable("MedicationAdherenceEntries");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.Notes).HasMaxLength(1000);
                entity.HasIndex(item => new { item.TenantId, item.PatientId, item.ScheduledAtUtc });
                entity.HasIndex(item => new { item.TenantId, item.PrescriptionId, item.ScheduledAtUtc })
                    .IsUnique().HasFilter("[IsDeleted] = 0");
                entity.HasOne<Prescription>().WithMany().HasForeignKey(item => item.PrescriptionId).OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<Prescription>(entity =>
            {
                entity.ToTable("Prescriptions");
                entity.Property(p => p.MedicationName).HasMaxLength(200).IsRequired();
                entity.Property(p => p.Dosage).HasMaxLength(200).IsRequired();
                entity.Property(p => p.Instructions).HasMaxLength(2000).IsRequired();
            });

            modelBuilder.Entity<MedicalReport>(entity =>
            {
                entity.ToTable("MedicalReports");
                entity.Property(p => p.Title).HasMaxLength(200).IsRequired();
                entity.Property(p => p.Content).HasMaxLength(10000).IsRequired();
            });

            modelBuilder.Entity<PatientReportPlainLanguageVersion>(entity =>
            {
                entity.ToTable("PatientReportPlainLanguageVersions");
                entity.Property(item => item.TenantId).HasMaxLength(100);
                entity.Property(item => item.SourceContentHash).HasMaxLength(64).IsRequired();
                entity.Property(item => item.PlainLanguageText).HasMaxLength(10000).IsRequired();
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.TenantId, item.MedicalReportId }).IsUnique()
                    .HasFilter("[IsDeleted] = 0");
                entity.HasIndex(item => new { item.TenantId, item.PatientId, item.Status });
                entity.HasOne<MedicalReport>().WithMany()
                    .HasForeignKey(item => item.MedicalReportId).OnDelete(DeleteBehavior.Cascade);
                entity.HasOne<AiAnalysis>().WithMany()
                    .HasForeignKey(item => item.AiAnalysisId).OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<AiAnalysis>(entity =>
            {
                entity.ToTable("AiAnalyses");
                entity.Property(p => p.Type).HasConversion<string>().HasMaxLength(40);
                entity.Property(p => p.AnalysisResult).HasMaxLength(10000).IsRequired();
                entity.Property(p => p.RiskScore).HasPrecision(5, 4);
            });

            modelBuilder.Entity<Notification>(entity =>
            {
                entity.ToTable("Notifications");
                entity.Property(p => p.Type).HasConversion<string>().HasMaxLength(40);
                entity.Property(p => p.Title).HasMaxLength(200).IsRequired();
                entity.Property(p => p.Message).HasMaxLength(2000).IsRequired();
                entity.HasIndex(p => new { p.ConsultationId, p.Type });
            });

            modelBuilder.Entity<ChatMessage>(entity =>
            {
                entity.ToTable("ChatMessages");
                entity.Property(p => p.SenderId).HasMaxLength(200).IsRequired();
                entity.Property(p => p.SenderRole).HasConversion<string>().HasMaxLength(30);
                entity.Property(p => p.Message).HasMaxLength(4000).IsRequired();
                entity.HasIndex(p => new { p.ConsultationId, p.SentAt });
            });

            modelBuilder.Entity<EmergencyIncident>(entity =>
            {
                entity.ToTable("EmergencyIncidents");
                entity.Property(p => p.Status).HasConversion<string>().HasMaxLength(30);
                entity.Property(p => p.AddressHint).HasMaxLength(500);
                entity.Property(p => p.RowVersion).IsRowVersion();
                entity.HasIndex(p => new { p.PatientId, p.CreatedAt });
                entity.HasIndex(p => new { p.OperatorId, p.Status });
                entity.HasMany(p => p.LocationSnapshots)
                    .WithOne()
                    .HasForeignKey(p => p.IncidentId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.Navigation(p => p.LocationSnapshots)
                    .HasField("_locationSnapshots")
                    .UsePropertyAccessMode(PropertyAccessMode.Field);
            });

            modelBuilder.Entity<EmergencyIncidentEvent>(entity =>
            {
                entity.ToTable("EmergencyIncidentEvents");
                entity.Property(p => p.Type).HasConversion<string>().HasMaxLength(40);
                entity.Property(p => p.ActorRole).HasConversion<string>().HasMaxLength(30);
                entity.Property(p => p.Details).HasMaxLength(1000);
                entity.HasIndex(p => new { p.IncidentId, p.CreatedAt });
                entity.HasOne<EmergencyIncident>()
                    .WithMany()
                    .HasForeignKey(p => p.IncidentId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<EmergencyLocationSnapshot>(entity =>
            {
                entity.ToTable("EmergencyLocationSnapshots");
                entity.Property(p => p.Source).HasConversion<string>().HasMaxLength(30);
                entity.HasIndex(p => new { p.IncidentId, p.CreatedAt });
            });

            modelBuilder.Entity<Ambulance>(entity =>
            {
                entity.ToTable("Ambulances");
                entity.Property(p => p.Name).HasMaxLength(150).IsRequired();
                entity.Property(p => p.PlateNumber).HasMaxLength(30).IsRequired();
                entity.Property(p => p.PhoneNumber).HasMaxLength(30);
                entity.Property(p => p.DeviceTokenHash).HasMaxLength(64);
                entity.Property(p => p.Capabilities).HasConversion(
                    value => System.Text.Json.JsonSerializer.Serialize(value, (System.Text.Json.JsonSerializerOptions?)null),
                    value => string.IsNullOrEmpty(value)
                        ? Array.Empty<string>()
                        : System.Text.Json.JsonSerializer.Deserialize<string[]>(value, (System.Text.Json.JsonSerializerOptions?)null) ?? Array.Empty<string>());
                entity.Property(p => p.Status).HasConversion<string>().HasMaxLength(30);
                entity.HasIndex(p => p.PlateNumber).IsUnique().HasFilter("[IsDeleted] = 0");
            });

            modelBuilder.Entity<CareConference>(entity =>
            {
                entity.ToTable("CareConferences");
                entity.Property(item => item.Title).HasMaxLength(200).IsRequired();
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(30);
                entity.Property(item => item.AiSummary).HasMaxLength(10000);
                entity.HasIndex(item => new { item.PatientId, item.ScheduledAt });
                entity.HasIndex(item => new { item.CreatedByDoctorId, item.Status });
            });

            modelBuilder.Entity<CareConferenceParticipant>(entity =>
            {
                entity.ToTable("CareConferenceParticipants");
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.ConferenceId, item.DoctorId }).IsUnique();
                entity.HasIndex(item => new { item.DoctorId, item.Status });
            });

            modelBuilder.Entity<CareConferenceNote>(entity =>
            {
                entity.ToTable("CareConferenceNotes");
                entity.Property(item => item.AuthorRole).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.Content).HasMaxLength(4000).IsRequired();
                entity.HasIndex(item => new { item.ConferenceId, item.CreatedAt });
                entity.HasOne<CareConference>().WithMany().HasForeignKey(item => item.ConferenceId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<CareConferenceDecision>(entity =>
            {
                entity.ToTable("CareConferenceDecisions");
                entity.Property(item => item.Decision).HasMaxLength(4000).IsRequired();
                entity.HasIndex(item => new { item.ConferenceId, item.CreatedAt });
                entity.HasOne<CareConference>().WithMany().HasForeignKey(item => item.ConferenceId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<SubscriptionPlan>(entity =>
            {
                entity.ToTable("SubscriptionPlans");
                entity.Property(item => item.Code).HasMaxLength(20).IsRequired();
                entity.Property(item => item.Name).HasMaxLength(100).IsRequired();
                entity.Property(item => item.Description).HasMaxLength(500).IsRequired();
                entity.Property(item => item.Price).HasPrecision(18, 2);
                entity.Property(item => item.Currency).HasMaxLength(3).IsRequired();
                entity.HasIndex(item => item.Code).IsUnique().HasFilter("[IsDeleted] = 0");
            });

            modelBuilder.Entity<Subscription>(entity =>
            {
                entity.ToTable("Subscriptions");
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.PaymentConversationId).HasMaxLength(100);
                entity.Property(item => item.PaymentToken).HasMaxLength(100);
                entity.Property(item => item.PaymentId).HasMaxLength(100);
                entity.HasIndex(item => new { item.UserId, item.Status, item.EndsAtUtc });
                entity.HasIndex(item => item.PaymentConversationId).IsUnique().HasFilter("[PaymentConversationId] IS NOT NULL");
                entity.HasIndex(item => item.PaymentToken).IsUnique().HasFilter("[PaymentToken] IS NOT NULL");
                entity.HasOne(item => item.Plan).WithMany().HasForeignKey(item => item.PlanId).OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<DicomStudy>(entity =>
            {
                entity.ToTable("DicomStudies");
                entity.Property(item => item.OriginalFileName).HasMaxLength(260).IsRequired();
                entity.Property(item => item.StoredRelativePath).HasMaxLength(500).IsRequired();
                entity.Property(item => item.StudyInstanceUid).HasMaxLength(100);
                entity.Property(item => item.SeriesInstanceUid).HasMaxLength(100);
                entity.Property(item => item.SopInstanceUid).HasMaxLength(100);
                entity.Property(item => item.Modality).HasMaxLength(30);
                entity.Property(item => item.Status).HasMaxLength(20).IsRequired();
                entity.Property(item => item.MetadataJson).HasMaxLength(10000);
                entity.Property(item => item.ClinicalNotes).HasMaxLength(4000);
                entity.HasIndex(item => new { item.PatientId, item.CreatedAt });
                entity.HasIndex(item => item.SopInstanceUid).IsUnique().HasFilter("[SopInstanceUid] IS NOT NULL");
            });

            modelBuilder.Entity<CareActionItem>(entity =>
            {
                entity.ToTable("CareActionItems");
                entity.Property(item => item.Description).HasMaxLength(1000).IsRequired();
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(30);
                entity.HasIndex(item => new { item.AssignedDoctorId, item.Status, item.DueAt });
                entity.HasIndex(item => new { item.PatientId, item.Status, item.DueAt });
                entity.HasOne<CareConference>().WithMany().HasForeignKey(item => item.ConferenceId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<RadiologyOrder>(entity =>
            {
                entity.ToTable("RadiologyOrders");
                entity.Property(item => item.RequestedExam).HasMaxLength(300).IsRequired();
                entity.Property(item => item.ClinicalIndication).HasMaxLength(4000).IsRequired();
                entity.Property(item => item.Priority).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.HasIndex(item => new { item.Priority, item.Status, item.CreatedAt });
                entity.HasIndex(item => new { item.AssignedRadiologistId, item.Status });
                entity.HasIndex(item => new { item.PatientId, item.CreatedAt });
            });

            modelBuilder.Entity<RadiologyReport>(entity =>
            {
                entity.ToTable("RadiologyReports");
                entity.Property(item => item.Findings).HasMaxLength(10000).IsRequired();
                entity.Property(item => item.Impression).HasMaxLength(4000).IsRequired();
                entity.Property(item => item.Recommendation).HasMaxLength(4000);
                entity.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
                entity.Property(item => item.SignatureHash).HasMaxLength(64);
                entity.HasIndex(item => new { item.RadiologyOrderId, item.Status, item.CreatedAt });
                entity.HasIndex(item => new { item.PatientId, item.CreatedAt });
                entity.HasIndex(item => item.RadiologistId);
            });

            modelBuilder.Entity<CriticalRadiologyResult>(entity =>
            {
                entity.ToTable("CriticalRadiologyResults");
                entity.Property(item => item.NotificationChannel).HasMaxLength(100).IsRequired();
                entity.HasIndex(item => new { item.RadiologyReportId, item.AcknowledgedAtUtc });
            });

            modelBuilder.Entity<PrivacyRequest>(entity =>
            {
                entity.ToTable("PrivacyRequests");
                entity.Property(item => item.SubjectRole).HasMaxLength(20).IsRequired();
                entity.Property(item => item.Type).HasConversion<string>().HasMaxLength(30);
                entity.Property(item => item.Details).HasMaxLength(2000).IsRequired();
                entity.Property(item => item.Status).HasMaxLength(20).IsRequired();
                entity.HasIndex(item => new { item.SubjectId, item.SubjectRole, item.CreatedAt });
            });
        }

        public override int SaveChanges(bool acceptAllChangesOnSuccess)
        {
            ApplyTenantOwnership();
            return base.SaveChanges(acceptAllChangesOnSuccess);
        }

        public override async Task<int> SaveChangesAsync(
            bool acceptAllChangesOnSuccess,
            CancellationToken cancellationToken = default)
        {
            ApplyTenantOwnership();

            var domainEvents = ChangeTracker.Entries<Entity>()
                .Select(entry => entry.Entity)
                .SelectMany(entity =>
                {
                    var events = entity.DomainEvents.ToList();
                    entity.ClearDomainEvents();
                    return events;
                })
                .ToList();

            var result = await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);

            foreach (var domainEvent in domainEvents)
                await publisher.Publish(domainEvent, cancellationToken);

            return result;
        }

        private void ApplyTenantOwnership()
        {
            var tenantId = CurrentTenantId;
            if (tenantId is null)
                return;

            foreach (var entry in ChangeTracker.Entries<Entity>().Where(entry => entry.State == EntityState.Added))
            {
                if (entry.Entity.TenantId is null)
                    entry.Entity.SetTenant(tenantId);
                else if (!string.Equals(entry.Entity.TenantId, tenantId, StringComparison.Ordinal))
                    throw new InvalidOperationException("A record cannot be created for a different tenant than the authenticated tenant.");
            }
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCarePlansAdherenceAndConsultationWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CancellationReason",
                table: "TelemedicineConsultations",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "DoctorConfirmedAtUtc",
                table: "TelemedicineConsultations",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PatientConfirmedAtUtc",
                table: "TelemedicineConsultations",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "MedicationAdherenceEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PrescriptionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    ScheduledAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RecordedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MedicationAdherenceEntries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MedicationAdherenceEntries_Prescriptions_PrescriptionId",
                        column: x => x.PrescriptionId,
                        principalTable: "Prescriptions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PatientCarePlans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedByDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Summary = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    StartsAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    TargetReviewAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastReviewedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PatientCarePlans", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PatientCarePlanGoals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CarePlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    DueAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ProgressPercent = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PatientCarePlanGoals", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PatientCarePlanGoals_PatientCarePlans_CarePlanId",
                        column: x => x.CarePlanId,
                        principalTable: "PatientCarePlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PatientCarePlanReviews",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CarePlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReviewedByDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReviewedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    NextReviewAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PatientCarePlanReviews", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PatientCarePlanReviews_PatientCarePlans_CarePlanId",
                        column: x => x.CarePlanId,
                        principalTable: "PatientCarePlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MedicationAdherenceEntries_PrescriptionId",
                table: "MedicationAdherenceEntries",
                column: "PrescriptionId");

            migrationBuilder.CreateIndex(
                name: "IX_MedicationAdherenceEntries_TenantId_PatientId_ScheduledAtUtc",
                table: "MedicationAdherenceEntries",
                columns: new[] { "TenantId", "PatientId", "ScheduledAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_MedicationAdherenceEntries_TenantId_PrescriptionId_ScheduledAtUtc",
                table: "MedicationAdherenceEntries",
                columns: new[] { "TenantId", "PrescriptionId", "ScheduledAtUtc" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_PatientCarePlanGoals_CarePlanId",
                table: "PatientCarePlanGoals",
                column: "CarePlanId");

            migrationBuilder.CreateIndex(
                name: "IX_PatientCarePlanGoals_TenantId_CarePlanId_Status_DueAtUtc",
                table: "PatientCarePlanGoals",
                columns: new[] { "TenantId", "CarePlanId", "Status", "DueAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PatientCarePlanReviews_CarePlanId",
                table: "PatientCarePlanReviews",
                column: "CarePlanId");

            migrationBuilder.CreateIndex(
                name: "IX_PatientCarePlanReviews_TenantId_CarePlanId_ReviewedAtUtc",
                table: "PatientCarePlanReviews",
                columns: new[] { "TenantId", "CarePlanId", "ReviewedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PatientCarePlans_TenantId_PatientId_Status_StartsAtUtc",
                table: "PatientCarePlans",
                columns: new[] { "TenantId", "PatientId", "Status", "StartsAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MedicationAdherenceEntries");

            migrationBuilder.DropTable(
                name: "PatientCarePlanGoals");

            migrationBuilder.DropTable(
                name: "PatientCarePlanReviews");

            migrationBuilder.DropTable(
                name: "PatientCarePlans");

            migrationBuilder.DropColumn(
                name: "CancellationReason",
                table: "TelemedicineConsultations");

            migrationBuilder.DropColumn(
                name: "DoctorConfirmedAtUtc",
                table: "TelemedicineConsultations");

            migrationBuilder.DropColumn(
                name: "PatientConfirmedAtUtc",
                table: "TelemedicineConsultations");
        }
    }
}

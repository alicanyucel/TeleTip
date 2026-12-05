using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTeleradiologyWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CriticalRadiologyResults",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RadiologyReportId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OrderingDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AcknowledgedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AcknowledgedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    NotificationChannel = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CriticalRadiologyResults", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RadiologyOrders",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OrderingDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DicomStudyId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AssignedRadiologistId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    RequestedExam = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    ClinicalIndication = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Priority = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RadiologyOrders", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RadiologyReports",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RadiologyOrderId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RadiologistId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DicomStudyId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Findings = table.Column<string>(type: "nvarchar(max)", maxLength: 10000, nullable: false),
                    Impression = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Recommendation = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    IsCriticalResult = table.Column<bool>(type: "bit", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    SignedByDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SignedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    SignatureHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RadiologyReports", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CriticalRadiologyResults_RadiologyReportId_AcknowledgedAtUtc",
                table: "CriticalRadiologyResults",
                columns: new[] { "RadiologyReportId", "AcknowledgedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyOrders_AssignedRadiologistId_Status",
                table: "RadiologyOrders",
                columns: new[] { "AssignedRadiologistId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyOrders_PatientId_CreatedAt",
                table: "RadiologyOrders",
                columns: new[] { "PatientId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyOrders_Priority_Status_CreatedAt",
                table: "RadiologyOrders",
                columns: new[] { "Priority", "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyReports_PatientId_CreatedAt",
                table: "RadiologyReports",
                columns: new[] { "PatientId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyReports_RadiologistId",
                table: "RadiologyReports",
                column: "RadiologistId");

            migrationBuilder.CreateIndex(
                name: "IX_RadiologyReports_RadiologyOrderId_Status_CreatedAt",
                table: "RadiologyReports",
                columns: new[] { "RadiologyOrderId", "Status", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CriticalRadiologyResults");

            migrationBuilder.DropTable(
                name: "RadiologyOrders");

            migrationBuilder.DropTable(
                name: "RadiologyReports");
        }
    }
}

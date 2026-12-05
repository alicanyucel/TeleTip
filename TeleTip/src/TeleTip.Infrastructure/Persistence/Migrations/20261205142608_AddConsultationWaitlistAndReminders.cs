using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddConsultationWaitlistAndReminders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ReminderSentForScheduledAtUtc",
                table: "TelemedicineConsultations",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ConsultationWaitlistEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AvailableFromUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AvailableUntilUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    OfferedScheduledAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    OfferExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ConsultationWaitlistEntries", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TelemedicineConsultations_DoctorId_ScheduledAt_Status",
                table: "TelemedicineConsultations",
                columns: new[] { "DoctorId", "ScheduledAt", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_ConsultationWaitlistEntries_DoctorId_Status_AvailableFromUtc_AvailableUntilUtc",
                table: "ConsultationWaitlistEntries",
                columns: new[] { "DoctorId", "Status", "AvailableFromUtc", "AvailableUntilUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_ConsultationWaitlistEntries_PatientId_Status",
                table: "ConsultationWaitlistEntries",
                columns: new[] { "PatientId", "Status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ConsultationWaitlistEntries");

            migrationBuilder.DropIndex(
                name: "IX_TelemedicineConsultations_DoctorId_ScheduledAt_Status",
                table: "TelemedicineConsultations");

            migrationBuilder.DropColumn(
                name: "ReminderSentForScheduledAtUtc",
                table: "TelemedicineConsultations");
        }
    }
}

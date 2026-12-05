using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddConsultationReadinessChecklists : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ConsultationReadinessChecklists",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ConsultationId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ChecklistVersion = table.Column<int>(type: "int", nullable: false),
                    PatientIdentityConfirmed = table.Column<bool>(type: "bit", nullable: false),
                    PatientLocationConfirmed = table.Column<bool>(type: "bit", nullable: false),
                    PrivacyAndAbilityToSpeakConfirmed = table.Column<bool>(type: "bit", nullable: false),
                    EmergencyPlanReviewed = table.Column<bool>(type: "bit", nullable: false),
                    RelevantRecordsReviewed = table.Column<bool>(type: "bit", nullable: false),
                    AudioVideoConnectionChecked = table.Column<bool>(type: "bit", nullable: false),
                    ReviewedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ConsultationReadinessChecklists", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ConsultationReadinessChecklists_ConsultationId_ReviewedAtUtc",
                table: "ConsultationReadinessChecklists",
                columns: new[] { "ConsultationId", "ReviewedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_ConsultationReadinessChecklists_DoctorId_ConsultationId",
                table: "ConsultationReadinessChecklists",
                columns: new[] { "DoctorId", "ConsultationId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ConsultationReadinessChecklists");
        }
    }
}

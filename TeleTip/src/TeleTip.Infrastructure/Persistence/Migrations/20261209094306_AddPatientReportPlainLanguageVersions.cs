using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPatientReportPlainLanguageVersions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PatientReportPlainLanguageVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MedicalReportId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AiAnalysisId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceContentHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PlainLanguageText = table.Column<string>(type: "nvarchar(max)", maxLength: 10000, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    GeneratedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ApprovedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ApprovedByDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PatientReportPlainLanguageVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PatientReportPlainLanguageVersions_AiAnalyses_AiAnalysisId",
                        column: x => x.AiAnalysisId,
                        principalTable: "AiAnalyses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PatientReportPlainLanguageVersions_MedicalReports_MedicalReportId",
                        column: x => x.MedicalReportId,
                        principalTable: "MedicalReports",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PatientReportPlainLanguageVersions_AiAnalysisId",
                table: "PatientReportPlainLanguageVersions",
                column: "AiAnalysisId");

            migrationBuilder.CreateIndex(
                name: "IX_PatientReportPlainLanguageVersions_MedicalReportId",
                table: "PatientReportPlainLanguageVersions",
                column: "MedicalReportId");

            migrationBuilder.CreateIndex(
                name: "IX_PatientReportPlainLanguageVersions_TenantId_MedicalReportId",
                table: "PatientReportPlainLanguageVersions",
                columns: new[] { "TenantId", "MedicalReportId" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_PatientReportPlainLanguageVersions_TenantId_PatientId_Status",
                table: "PatientReportPlainLanguageVersions",
                columns: new[] { "TenantId", "PatientId", "Status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PatientReportPlainLanguageVersions");
        }
    }
}

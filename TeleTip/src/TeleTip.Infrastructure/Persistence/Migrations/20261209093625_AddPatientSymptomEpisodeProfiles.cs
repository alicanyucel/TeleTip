using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPatientSymptomEpisodeProfiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PatientSymptomEpisodeProfiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientSymptomEntryId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OnsetAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DurationMinutes = table.Column<int>(type: "int", nullable: true),
                    BodyLocation = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    PatientReportedTrigger = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    PatientReportedRelief = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    AssociatedSymptoms = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ActivityImpact = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PatientSymptomEpisodeProfiles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PatientSymptomEpisodeProfiles_PatientSymptomEntries_PatientSymptomEntryId",
                        column: x => x.PatientSymptomEntryId,
                        principalTable: "PatientSymptomEntries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PatientSymptomEpisodeProfiles_PatientSymptomEntryId",
                table: "PatientSymptomEpisodeProfiles",
                column: "PatientSymptomEntryId");

            migrationBuilder.CreateIndex(
                name: "IX_PatientSymptomEpisodeProfiles_TenantId_PatientId_PatientSymptomEntryId",
                table: "PatientSymptomEpisodeProfiles",
                columns: new[] { "TenantId", "PatientId", "PatientSymptomEntryId" },
                unique: true,
                filter: "[IsDeleted] = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PatientSymptomEpisodeProfiles");
        }
    }
}

using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDicomStudies : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DicomStudies",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UploadedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OriginalFileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: false),
                    StoredRelativePath = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    StudyInstanceUid = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SeriesInstanceUid = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SopInstanceUid = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Modality = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    StudyDate = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SeriesDescription = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    StudyDescription = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    MetadataJson = table.Column<string>(type: "nvarchar(max)", maxLength: 10000, nullable: true),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    AiAnalysisId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DicomStudies", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DicomStudies_PatientId_CreatedAt",
                table: "DicomStudies",
                columns: new[] { "PatientId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_DicomStudies_SopInstanceUid",
                table: "DicomStudies",
                column: "SopInstanceUid",
                unique: true,
                filter: "[SopInstanceUid] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DicomStudies");
        }
    }
}

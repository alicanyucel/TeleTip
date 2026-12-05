using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCareConferenceParticipantsAndSharingConsent : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "PatientSharingConsentAtUtc",
                table: "CareConferences",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PatientSharingRevokedAtUtc",
                table: "CareConferences",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CareConferenceParticipants",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ConferenceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PatientId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    InvitedByDoctorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    InvitedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AcceptedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    TenantId = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CareConferenceParticipants", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CareConferenceParticipants_ConferenceId_DoctorId",
                table: "CareConferenceParticipants",
                columns: new[] { "ConferenceId", "DoctorId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CareConferenceParticipants_DoctorId_Status",
                table: "CareConferenceParticipants",
                columns: new[] { "DoctorId", "Status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CareConferenceParticipants");

            migrationBuilder.DropColumn(
                name: "PatientSharingConsentAtUtc",
                table: "CareConferences");

            migrationBuilder.DropColumn(
                name: "PatientSharingRevokedAtUtc",
                table: "CareConferences");
        }
    }
}

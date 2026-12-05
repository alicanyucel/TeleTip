using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPrescriptionReportDocumentSignatures : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SignatureHash",
                table: "Prescriptions",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SignedAtUtc",
                table: "Prescriptions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SignedByDoctorId",
                table: "Prescriptions",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SignatureHash",
                table: "MedicalReports",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SignedAtUtc",
                table: "MedicalReports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SignedByDoctorId",
                table: "MedicalReports",
                type: "uniqueidentifier",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SignatureHash",
                table: "Prescriptions");

            migrationBuilder.DropColumn(
                name: "SignedAtUtc",
                table: "Prescriptions");

            migrationBuilder.DropColumn(
                name: "SignedByDoctorId",
                table: "Prescriptions");

            migrationBuilder.DropColumn(
                name: "SignatureHash",
                table: "MedicalReports");

            migrationBuilder.DropColumn(
                name: "SignedAtUtc",
                table: "MedicalReports");

            migrationBuilder.DropColumn(
                name: "SignedByDoctorId",
                table: "MedicalReports");
        }
    }
}

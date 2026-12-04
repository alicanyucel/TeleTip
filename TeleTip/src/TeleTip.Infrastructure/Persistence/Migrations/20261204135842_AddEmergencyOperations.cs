using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEmergencyOperations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "EmergencyAllergies",
                table: "Patients",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyConditions",
                table: "Patients",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyContactName",
                table: "Patients",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyContactPhone",
                table: "Patients",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyMedications",
                table: "Patients",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "EmergencyProfileSharingEnabled",
                table: "Patients",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "Capabilities",
                table: "Ambulances",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.AddColumn<DateTime>(
                name: "LastHeartbeatAt",
                table: "Ambulances",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EmergencyAllergies",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "EmergencyConditions",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "EmergencyContactName",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "EmergencyContactPhone",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "EmergencyMedications",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "EmergencyProfileSharingEnabled",
                table: "Patients");

            migrationBuilder.DropColumn(
                name: "Capabilities",
                table: "Ambulances");

            migrationBuilder.DropColumn(
                name: "LastHeartbeatAt",
                table: "Ambulances");
        }
    }
}

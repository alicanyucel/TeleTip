using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TeleTip.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSmartProfileImageStorage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BiometricImageContentType",
                table: "SmartProfileSnapshots",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "BiometricImageEncrypted",
                table: "SmartProfileSnapshots",
                type: "varbinary(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IdentityImageContentType",
                table: "SmartProfileSnapshots",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "IdentityImageEncrypted",
                table: "SmartProfileSnapshots",
                type: "varbinary(max)",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ImageStorageConsentGranted",
                table: "SmartProfileSnapshots",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "ImageStorageConsentedAtUtc",
                table: "SmartProfileSnapshots",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ImagesExpireAtUtc",
                table: "SmartProfileSnapshots",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SmartProfileSnapshots_ImagesExpireAtUtc",
                table: "SmartProfileSnapshots",
                column: "ImagesExpireAtUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SmartProfileSnapshots_ImagesExpireAtUtc",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "BiometricImageContentType",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "BiometricImageEncrypted",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "IdentityImageContentType",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "IdentityImageEncrypted",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "ImageStorageConsentGranted",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "ImageStorageConsentedAtUtc",
                table: "SmartProfileSnapshots");

            migrationBuilder.DropColumn(
                name: "ImagesExpireAtUtc",
                table: "SmartProfileSnapshots");
        }
    }
}

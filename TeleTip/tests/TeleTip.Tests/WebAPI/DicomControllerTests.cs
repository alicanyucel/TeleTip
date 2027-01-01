using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Ai;
using MyProject.Application.Abstractions.Dicom;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Controllers;
using NSubstitute;

namespace MyProject.Tests.WebAPI;

public sealed class DicomControllerTests
{
    [Fact]
    public async Task Upload_DuplicateSopInstanceUidReturnsConflictWithoutSavingFileOrRecord()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        var tenantService = Substitute.For<ITenantService>();
        tenantService.GetCurrentTenantId().Returns("clinic-a");
        var patientId = Guid.NewGuid();
        var existingStudy = DicomStudy.Create(patientId, Guid.NewGuid(), "existing.dcm", "App_Data/existing.dcm");
        existingStudy.SetTenant("clinic-a");
        existingStudy.SetDicomMetadata("study-uid", "series-uid", "duplicate-sop-uid", "MR", "20270101", null, null, "{}");

        var contentRootPath = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(contentRootPath);
        try
        {
            await using var db = new AppDbContext(options, Substitute.For<IPublisher>(), tenantService);
            db.DicomStudies.Add(existingStudy);
            await db.SaveChangesAsync();

            var dicomParser = Substitute.For<IDicomParser>();
            dicomParser.ParseAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>())
                .Returns(new DicomMetadata("study-uid", "series-uid", "duplicate-sop-uid", "MR", "20270101", null, null, "{}"));
            var environment = Substitute.For<IWebHostEnvironment>();
            environment.ContentRootPath.Returns(contentRootPath);
            var controller = new DicomController(
                db,
                dicomParser,
                Substitute.For<IAiAnalysisEngine>(),
                environment,
                Substitute.For<INotificationDeliveryService>())
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext
                    {
                        User = new ClaimsPrincipal(new ClaimsIdentity(
                        [
                            new Claim(ClaimTypes.NameIdentifier, patientId.ToString()),
                            new Claim(ClaimTypes.Role, "Patient")
                        ], "test"))
                    }
                }
            };
            var fileBytes = new byte[] { 1, 2, 3 };
            var formFile = new FormFile(new MemoryStream(fileBytes), 0, fileBytes.Length, "File", "duplicate.dcm");

            var result = await controller.Upload(
                new DicomController.DicomUploadRequest(patientId, formFile),
                default);

            var response = Assert.IsType<ConflictObjectResult>(result);
            var problem = Assert.IsType<ProblemDetails>(response.Value);
            Assert.Equal("Bu DICOM dosyası daha önce yüklenmiş.", problem.Detail);
            Assert.Single(db.DicomStudies);
            Assert.Empty(Directory.GetFiles(Path.Combine(contentRootPath, "App_Data", "dicom", patientId.ToString("D"))));
        }
        finally
        {
            Directory.Delete(contentRootPath, recursive: true);
        }
    }

    [Fact]
    public async Task GetList_AdminSeesDicomStudiesWithinTheirTenantWithoutConsultation()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        var tenantService = Substitute.For<ITenantService>();
        tenantService.GetCurrentTenantId().Returns("clinic-a");
        var adminId = Guid.NewGuid();
        var study = DicomStudy.Create(Guid.NewGuid(), adminId, "sample.dcm", "App_Data/sample.dcm");
        study.SetTenant("clinic-a");
        study.SetDicomMetadata("study-uid", "series-uid", "sop-uid", "MR", "20270101", null, "Synthetic MR", "{}");

        await using var db = new AppDbContext(options, Substitute.For<IPublisher>(), tenantService);
        db.DicomStudies.Add(study);
        await db.SaveChangesAsync();

        var controller = new DicomController(
            db,
            Substitute.For<IDicomParser>(),
            Substitute.For<IAiAnalysisEngine>(),
            Substitute.For<IWebHostEnvironment>(),
            Substitute.For<INotificationDeliveryService>())
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                    [
                        new Claim(ClaimTypes.NameIdentifier, adminId.ToString()),
                        new Claim(ClaimTypes.Role, "Admin")
                    ], "test"))
                }
            }
        };

        var result = await controller.GetList(default);

        var response = Assert.IsType<OkObjectResult>(result);
        var records = Assert.IsAssignableFrom<IEnumerable<DicomController.DicomStudyResponse>>(response.Value);
        Assert.Collection(records, item => Assert.Equal(study.Id, item.Id));
    }
}

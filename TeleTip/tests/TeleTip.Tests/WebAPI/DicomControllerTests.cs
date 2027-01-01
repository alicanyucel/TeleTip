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

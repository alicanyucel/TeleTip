using FluentAssertions;
using MyProject.Application.Abstractions.Ai;
using MyProject.Application.Abstractions.Persistence;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Abstractions;
using MyProject.Domain.Entities;
using NSubstitute;

namespace MyProject.Tests.Application.TeleCare;

public sealed class GenerateAiAnalysisCommandHandlerTests
{
    private readonly ITeleCareRepository _repository = Substitute.For<ITeleCareRepository>();
    private readonly IAiAnalysisEngine _engine = Substitute.For<IAiAnalysisEngine>();

    [Fact]
    public async Task Handle_WithMeasurementsAndValidDraft_PersistsAnalysis()
    {
        var patientId = Guid.NewGuid();
        var measurement = HealthMeasurement.Create(
            patientId, MeasurementType.HeartRate, 72, "bpm", DateTime.UtcNow).Value;
        _repository.GetRecentHealthMeasurementsAsync(patientId, 100, Arg.Any<CancellationToken>())
            .Returns([measurement]);
        _engine.AnalyzeAsync(AnalysisType.General, Arg.Any<IReadOnlyCollection<HealthMeasurement>>(), Arg.Any<string?>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(new AiAnalysisDraft("Measurement summary", 0.4m)));
        var handler = new GenerateAiAnalysisCommandHandler(_repository, _engine);

        var result = await handler.Handle(
            new GenerateAiAnalysisCommand(patientId, null, AnalysisType.General), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeEmpty();
        await _repository.Received(1).AddAsync(Arg.Is<AiAnalysis>(analysis =>
            analysis.PatientId == patientId && analysis.AnalysisResult == "Measurement summary" && analysis.RiskScore == 0.4m),
            Arg.Any<CancellationToken>());
        await _repository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithContextAndNoMeasurements_PersistsAnalysis()
    {
        var patientId = Guid.NewGuid();
        _repository.GetRecentHealthMeasurementsAsync(patientId, 100, Arg.Any<CancellationToken>())
            .Returns(Array.Empty<HealthMeasurement>());
        _engine.AnalyzeAsync(AnalysisType.SymptomTimeline, Arg.Any<IReadOnlyCollection<HealthMeasurement>>(), "{}", Arg.Any<CancellationToken>())
            .Returns(Result.Success(new AiAnalysisDraft("No symptoms were explicitly recorded.", null)));
        var handler = new GenerateAiAnalysisCommandHandler(_repository, _engine);

        var result = await handler.Handle(
            new GenerateAiAnalysisCommand(patientId, null, AnalysisType.SymptomTimeline, "{}"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        await _repository.Received(1).AddAsync(Arg.Is<AiAnalysis>(analysis =>
            analysis.Type == AnalysisType.SymptomTimeline && analysis.RiskScore == null), Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData(AnalysisType.SpecialtyRoutingSuggestion)]
    [InlineData(AnalysisType.CulturalSymptomInterpretation)]
    [InlineData(AnalysisType.DoctorNoteTranslation)]
    [InlineData(AnalysisType.NutritionAndSleepRoutineReview)]
    public async Task Handle_ContextOnlyAnalysis_DoesNotLoadHealthMeasurements(AnalysisType type)
    {
        var patientId = Guid.NewGuid();
        _engine.AnalyzeAsync(type, Arg.Is<IReadOnlyCollection<HealthMeasurement>>(items => items.Count == 0), "{}", Arg.Any<CancellationToken>())
            .Returns(Result.Success(new AiAnalysisDraft("Cautious navigation aid.", null)));
        var handler = new GenerateAiAnalysisCommandHandler(_repository, _engine);

        var result = await handler.Handle(
            new GenerateAiAnalysisCommand(patientId, null, type, "{}"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        await _repository.DidNotReceive().GetRecentHealthMeasurementsAsync(
            patientId, 100, Arg.Any<CancellationToken>());
        await _repository.Received(1).AddAsync(Arg.Is<AiAnalysis>(analysis => analysis.Type == type), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_RiskDetection_PersistsAsDoctorReviewAnalysis()
    {
        var patientId = Guid.NewGuid();
        var measurement = HealthMeasurement.Create(
            patientId, MeasurementType.HeartRate, 110, "bpm", DateTime.UtcNow).Value;
        _repository.GetRecentHealthMeasurementsAsync(patientId, 100, Arg.Any<CancellationToken>())
            .Returns([measurement]);
        _engine.AnalyzeAsync(AnalysisType.RiskDetection, Arg.Any<IReadOnlyCollection<HealthMeasurement>>(), Arg.Any<string?>(), Arg.Any<CancellationToken>())
            .Returns(Result.Success(new AiAnalysisDraft("An unusual change needs clinician review.", 0.8m)));
        var handler = new GenerateAiAnalysisCommandHandler(_repository, _engine);

        var result = await handler.Handle(
            new GenerateAiAnalysisCommand(patientId, null, AnalysisType.RiskDetection), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        await _repository.Received(1).AddAsync(Arg.Is<AiAnalysis>(analysis =>
            analysis.Type == AnalysisType.RiskDetection && analysis.RequiresDoctorReview && analysis.RiskScore == 0.8m),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithoutMeasurements_DoesNotCallEngineOrPersist()
    {
        var patientId = Guid.NewGuid();
        _repository.GetRecentHealthMeasurementsAsync(patientId, 100, Arg.Any<CancellationToken>())
            .Returns(Array.Empty<HealthMeasurement>());
        var handler = new GenerateAiAnalysisCommandHandler(_repository, _engine);

        var result = await handler.Handle(
            new GenerateAiAnalysisCommand(patientId, null, AnalysisType.General), CancellationToken.None);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().Be("Validation.Measurements");
        await _engine.DidNotReceive().AnalyzeAsync(
            Arg.Any<AnalysisType>(), Arg.Any<IReadOnlyCollection<HealthMeasurement>>(), Arg.Any<string?>(), Arg.Any<CancellationToken>());
        await _repository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}

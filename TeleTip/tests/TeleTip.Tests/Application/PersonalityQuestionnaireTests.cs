using MyProject.Application.Features.PersonalityAssessment;
using FluentAssertions;

namespace TeleTip.Tests.Application;

public sealed class PersonalityQuestionnaireTests
{
    [Fact]
    public void GetQuestions_Returns250OriginalQuestionsAcrossFiveTraits()
    {
        var questions = PersonalityQuestionnaire.GetQuestions();

        questions.Should().HaveCount(250);
        questions.Select(question => question.Trait).Distinct().Should().HaveCount(5);
        questions.GroupBy(question => question.Trait).Should().OnlyContain(group => group.Count() == 50);
    }

    [Fact]
    public void Calculate_NeutralAnswers_ReturnsMiddleScoreForEveryTrait()
    {
        var answers = PersonalityQuestionnaire.GetQuestions().ToDictionary(question => question.Id, _ => 3);

        var result = PersonalityQuestionnaire.Calculate(answers, DateTime.UtcNow);

        result.AnsweredQuestionCount.Should().Be(250);
        result.Scores.Should().OnlyContain(score => score.Score == 50);
    }

    [Fact]
    public void Calculate_AppliesReverseScoring()
    {
        var answers = PersonalityQuestionnaire.GetQuestions().ToDictionary(question => question.Id, _ => 3);
        answers[1] = 5;
        answers[2] = 1;

        var result = PersonalityQuestionnaire.Calculate(answers, DateTime.UtcNow);

        result.Scores[0].Score.Should().Be(52);
    }

    [Fact]
    public void Calculate_RejectsMissingAnswersAndOutOfRangeValues()
    {
        var incompleteAnswers = PersonalityQuestionnaire.GetQuestions()
            .Take(249)
            .ToDictionary(question => question.Id, _ => 3);
        var invalidAnswers = PersonalityQuestionnaire.GetQuestions()
            .ToDictionary(question => question.Id, _ => 3);
        invalidAnswers[1] = 6;

        var missingException = Assert.Throws<ArgumentException>(() =>
            PersonalityQuestionnaire.Calculate(incompleteAnswers, DateTime.UtcNow));
        var rangeException = Assert.Throws<ArgumentOutOfRangeException>(() =>
            PersonalityQuestionnaire.Calculate(invalidAnswers, DateTime.UtcNow));

        missingException.Message.Should().Contain("250");
        rangeException.Message.Should().Contain("between 1 and 5");
    }
}

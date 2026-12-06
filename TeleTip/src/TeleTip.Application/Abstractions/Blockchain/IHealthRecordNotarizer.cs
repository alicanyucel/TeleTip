using MyProject.Domain.Abstractions;

namespace MyProject.Application.Abstractions.Blockchain
{
    public interface IHealthRecordNotarizer
    {
        Task<Result<BlockchainNotarizationResult>> NotarizeAsync(
            Guid recordId,
            string recordType,
            string canonicalPayload,
            CancellationToken cancellationToken = default);

        Task<Result<BlockchainRecordDetails>> GetRegistrationAsync(
            Guid recordId,
            string recordType,
            CancellationToken cancellationToken = default);

        Task<Result<BlockchainRecordDetails>> RevokeAsync(
            Guid recordId,
            string recordType,
            CancellationToken cancellationToken = default);
    }

    public sealed record BlockchainNotarizationResult(
        Guid RecordId,
        string RecordHash,
        string TransactionHash,
        long BlockNumber,
        bool AlreadyRegistered);

    public sealed record BlockchainRecordDetails(
        Guid RecordId,
        string RecordType,
        string RecordHash,
        string Submitter,
        DateTime RegisteredAtUtc,
        long BlockNumber,
        bool IsRevoked);
}

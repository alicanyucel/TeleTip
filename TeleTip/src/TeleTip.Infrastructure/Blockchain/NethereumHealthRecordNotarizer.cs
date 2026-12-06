using Microsoft.Extensions.Options;
using MyProject.Application.Abstractions.Blockchain;
using MyProject.Domain.Abstractions;
using Nethereum.Web3;
using Nethereum.Web3.Accounts;
using System.Security.Cryptography;
using System.Text;

namespace MyProject.Infrastructure.Blockchain
{
    internal sealed class NethereumHealthRecordNotarizer : IHealthRecordNotarizer
    {
        private readonly BlockchainOptions _options;

        public NethereumHealthRecordNotarizer(IOptions<BlockchainOptions> options)
        {
            _options = options.Value;
        }

        public async Task<Result<BlockchainNotarizationResult>> NotarizeAsync(
            Guid recordId,
            string recordType,
            string canonicalPayload,
            CancellationToken cancellationToken = default)
        {
            if (recordId == Guid.Empty)
                return Result.Failure<BlockchainNotarizationResult>(
                    Error.Validation(nameof(recordId), "Record id is required."));
            if (string.IsNullOrWhiteSpace(recordType))
                return Result.Failure<BlockchainNotarizationResult>(
                    Error.Validation(nameof(recordType), "Record type is required."));
            if (string.IsNullOrWhiteSpace(canonicalPayload))
                return Result.Failure<BlockchainNotarizationResult>(
                    Error.Validation(nameof(canonicalPayload), "Record payload is required."));
            if (string.IsNullOrWhiteSpace(_options.ContractAddress) || string.IsNullOrWhiteSpace(_options.PrivateKey))
                return Result.Failure<BlockchainNotarizationResult>(
                    Error.Validation("Blockchain", "ContractAddress and PrivateKey must be configured."));

            try
            {
                var recordHash = SHA256.HashData(Encoding.UTF8.GetBytes(canonicalPayload));
                var recordIdHash = CreateRecordIdHash(recordType, recordId);
                var web3 = new Web3(new Account(_options.PrivateKey, _options.ChainId), _options.RpcUrl);
                var current = await GetRegistrationByIdAsync(web3, recordIdHash);
                var hashHex = Convert.ToHexString(recordHash);

                if (current.Exists && current.RecordHash.SequenceEqual(recordHash) && !current.IsRevoked)
                {
                    return Result.Success(new BlockchainNotarizationResult(
                        recordId, hashHex, string.Empty, (long)current.BlockNumber, true));
                }

                var transaction = new RegisterHealthRecordFunction
                {
                    RecordHash = recordHash,
                    RecordId = recordIdHash
                };
                var transactionHandler = web3.Eth.GetContractTransactionHandler<RegisterHealthRecordFunction>();
                var receipt = await transactionHandler.SendRequestAndWaitForReceiptAsync(
                    _options.ContractAddress,
                    transaction);

                return Result.Success(new BlockchainNotarizationResult(
                    recordId, hashHex, receipt.TransactionHash, (long)receipt.BlockNumber.Value, false));
            }
            catch (Exception exception)
            {
                return Result.Failure<BlockchainNotarizationResult>(
                    new Error("Blockchain.NotarizationFailed", exception.Message));
            }
        }

        public async Task<Result<BlockchainRecordDetails>> GetRegistrationAsync(
            Guid recordId,
            string recordType,
            CancellationToken cancellationToken = default)
        {
            var validationError = ValidateRecordKey(recordId, recordType);
            if (validationError is not null)
                return Result.Failure<BlockchainRecordDetails>(validationError);
            if (string.IsNullOrWhiteSpace(_options.ContractAddress))
                return Result.Failure<BlockchainRecordDetails>(
                    Error.Validation("Blockchain", "ContractAddress must be configured."));

            try
            {
                var web3 = new Web3(_options.RpcUrl);
                var current = await GetRegistrationByIdAsync(web3, CreateRecordIdHash(recordType, recordId));
                if (!current.Exists)
                    return Result.Failure<BlockchainRecordDetails>(Error.NotFound("BlockchainRecord"));

                return Result.Success(ToDetails(recordId, recordType, current));
            }
            catch (Exception exception)
            {
                return Result.Failure<BlockchainRecordDetails>(
                    new Error("Blockchain.ReadFailed", exception.Message));
            }
        }

        public async Task<Result<BlockchainRecordDetails>> RevokeAsync(
            Guid recordId,
            string recordType,
            CancellationToken cancellationToken = default)
        {
            var validationError = ValidateRecordKey(recordId, recordType);
            if (validationError is not null)
                return Result.Failure<BlockchainRecordDetails>(validationError);
            if (string.IsNullOrWhiteSpace(_options.ContractAddress) || string.IsNullOrWhiteSpace(_options.PrivateKey))
                return Result.Failure<BlockchainRecordDetails>(
                    Error.Validation("Blockchain", "ContractAddress and PrivateKey must be configured."));

            try
            {
                var recordIdHash = CreateRecordIdHash(recordType, recordId);
                var web3 = new Web3(new Account(_options.PrivateKey, _options.ChainId), _options.RpcUrl);
                var current = await GetRegistrationByIdAsync(web3, recordIdHash);
                if (!current.Exists)
                    return Result.Failure<BlockchainRecordDetails>(Error.NotFound("BlockchainRecord"));
                if (current.IsRevoked)
                    return Result.Success(ToDetails(recordId, recordType, current));

                var transaction = new RevokeHealthRecordFunction { RecordId = recordIdHash };
                var transactionHandler = web3.Eth.GetContractTransactionHandler<RevokeHealthRecordFunction>();
                await transactionHandler.SendRequestAndWaitForReceiptAsync(_options.ContractAddress, transaction);
                var revoked = await GetRegistrationByIdAsync(web3, recordIdHash);
                return Result.Success(ToDetails(recordId, recordType, revoked));
            }
            catch (Exception exception)
            {
                return Result.Failure<BlockchainRecordDetails>(
                    new Error("Blockchain.RevocationFailed", exception.Message));
            }
        }

        private async Task<GetRegistrationByIdOutputDTO> GetRegistrationByIdAsync(Web3 web3, byte[] recordIdHash)
        {
            var query = new GetRegistrationByIdFunction { RecordId = recordIdHash };
            var queryHandler = web3.Eth.GetContractQueryHandler<GetRegistrationByIdFunction>();
            return await queryHandler.QueryDeserializingToObjectAsync<GetRegistrationByIdOutputDTO>(
                query, _options.ContractAddress);
        }

        private static BlockchainRecordDetails ToDetails(
            Guid recordId,
            string recordType,
            GetRegistrationByIdOutputDTO registration) => new(
                recordId,
                recordType,
                Convert.ToHexString(registration.RecordHash),
                registration.Submitter,
                DateTimeOffset.FromUnixTimeSeconds((long)registration.RegisteredAt).UtcDateTime,
                (long)registration.BlockNumber,
                registration.IsRevoked);

        private static byte[] CreateRecordIdHash(string recordType, Guid recordId) =>
            SHA256.HashData(Encoding.UTF8.GetBytes($"{recordType.Trim().ToLowerInvariant()}:{recordId:N}"));

        private static Error? ValidateRecordKey(Guid recordId, string recordType)
        {
            if (recordId == Guid.Empty)
                return Error.Validation(nameof(recordId), "Record id is required.");
            return string.IsNullOrWhiteSpace(recordType)
                ? Error.Validation(nameof(recordType), "Record type is required.")
                : null;
        }
    }
}

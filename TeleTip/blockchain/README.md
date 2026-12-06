# Local EVM notarization

The application stores only SHA-256 hashes of health records on-chain. Sensitive health data is never sent to the blockchain.

## Start a local Hardhat node

```powershell
cd blockchain
npm install
npm run node
```

In another terminal, deploy the registry:

```powershell
cd blockchain
npm run deploy:local
```

Copy the deployment address into `Blockchain:ContractAddress` using user secrets or an environment variable. Configure `Blockchain:PrivateKey` with the same account that deployed the contract; only that owner account can register or revoke records:

```powershell
dotnet user-secrets init --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Blockchain:ContractAddress" "0x..." --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
dotnet user-secrets set "Blockchain:PrivateKey" "0x..." --project .\src\TeleTip.WebAPI\TeleTip.WebAPI.csproj
```

The API supports creating and updating a notarization, reading its latest state by record type and ID, and revoking it. Blockchain records cannot be physically updated or deleted: each update is an immutable new version, while delete adds a revocation marker and preserves the full history. The `IHealthRecordNotarizer` hashes the canonical database record with SHA-256; sensitive health data is never submitted on-chain.

The updated contract must be deployed to a new address before using these endpoints. Set `Blockchain:ContractAddress` to that address; contracts already deployed are immutable and do not gain the new functions.

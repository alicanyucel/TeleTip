// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract HealthRecordRegistry {
	struct Registration {
		address submitter;
		uint64 registeredAt;
		uint256 blockNumber;
	}

	struct CurrentRecord {
		bytes32 recordHash;
		address submitter;
		uint64 registeredAt;
		uint256 blockNumber;
		bool revoked;
		bool exists;
	}

	address public immutable owner;
	mapping(bytes32 => Registration) private registrations;
	mapping(bytes32 => CurrentRecord) private recordsById;

	constructor() {
		owner = msg.sender;
	}

	modifier onlyOwner() {
		require(msg.sender == owner, "Only registry owner");
		_;
	}

	event HealthRecordRegistered(
		bytes32 indexed recordHash,
		bytes32 indexed recordId,
		address indexed submitter,
		uint256 blockNumber,
		uint64 registeredAt
	);
	event HealthRecordRevoked(bytes32 indexed recordId, address indexed submitter, uint256 blockNumber, uint64 revokedAt);

	function registerHealthRecord(bytes32 recordHash, bytes32 recordId)
		external
		onlyOwner
		returns (bool alreadyRegistered)
	{
		CurrentRecord storage current = recordsById[recordId];
		if (current.exists && current.recordHash == recordHash && !current.revoked) {
			return true;
		}

		Registration storage registration = registrations[recordHash];
		if (registration.registeredAt == 0) {
			registrations[recordHash] = Registration({
				submitter: msg.sender,
				registeredAt: uint64(block.timestamp),
				blockNumber: block.number
			});
		}

		recordsById[recordId] = CurrentRecord({
			recordHash: recordHash,
			submitter: msg.sender,
			registeredAt: uint64(block.timestamp),
			blockNumber: block.number,
			revoked: false,
			exists: true
		});

		emit HealthRecordRegistered(
			recordHash,
			recordId,
			msg.sender,
			block.number,
			uint64(block.timestamp)
		);

		return false;
	}

	function getRegistration(bytes32 recordHash)
		external
		view
		returns (address submitter, uint64 registeredAt, uint256 blockNumber)
	{
		Registration memory registration = registrations[recordHash];
		require(registration.registeredAt != 0, "Record is not registered");
		return (
			registration.submitter,
			registration.registeredAt,
			registration.blockNumber
		);
	}

	function getRegistrationById(bytes32 recordId)
		external
		view
		returns (bytes32 recordHash, address submitter, uint64 registeredAt, uint256 blockNumber, bool revoked, bool exists)
	{
		CurrentRecord memory current = recordsById[recordId];
		return (
			current.recordHash,
			current.submitter,
			current.registeredAt,
			current.blockNumber,
			current.revoked,
			current.exists
		);
	}

	function revokeHealthRecord(bytes32 recordId) external onlyOwner returns (bool) {
		CurrentRecord storage current = recordsById[recordId];
		require(current.exists, "Record is not registered");
		if (current.revoked) {
			return true;
		}

		current.revoked = true;
		emit HealthRecordRevoked(recordId, msg.sender, block.number, uint64(block.timestamp));
		return false;
	}

	function isRegistered(bytes32 recordHash) external view returns (bool) {
		return registrations[recordHash].registeredAt != 0;
	}
}

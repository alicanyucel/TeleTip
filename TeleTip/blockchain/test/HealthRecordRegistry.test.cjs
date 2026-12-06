const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("HealthRecordRegistry", function () {
  async function deployRegistry() {
    const [owner, other] = await ethers.getSigners();
    const registry = await ethers.deployContract("HealthRecordRegistry");
    await registry.waitForDeployment();
    return { registry, owner, other };
  }

  it("creates a registration and returns it by record id", async function () {
    const { registry } = await deployRegistry();
    const recordId = ethers.keccak256(ethers.toUtf8Bytes("measurement:record-1"));
    const recordHash = ethers.sha256(ethers.toUtf8Bytes("record version 1"));

    await registry.registerHealthRecord(recordHash, recordId);

    const result = await registry.getRegistrationById(recordId);
    expect(result.recordHash).to.equal(recordHash);
    expect(result.exists).to.equal(true);
    expect(result.revoked).to.equal(false);
    expect(await registry.isRegistered(recordHash)).to.equal(true);
  });

  it("keeps previous hashes when an updated version becomes current", async function () {
    const { registry } = await deployRegistry();
    const recordId = ethers.keccak256(ethers.toUtf8Bytes("report:record-2"));
    const firstHash = ethers.sha256(ethers.toUtf8Bytes("version 1"));
    const secondHash = ethers.sha256(ethers.toUtf8Bytes("version 2"));

    await registry.registerHealthRecord(firstHash, recordId);
    await registry.registerHealthRecord(secondHash, recordId);

    const current = await registry.getRegistrationById(recordId);
    expect(current.recordHash).to.equal(secondHash);
    expect(await registry.isRegistered(firstHash)).to.equal(true);
    expect(await registry.isRegistered(secondHash)).to.equal(true);
  });

  it("revokes the current registration without deleting its history", async function () {
    const { registry } = await deployRegistry();
    const recordId = ethers.keccak256(ethers.toUtf8Bytes("analysis:record-3"));
    const recordHash = ethers.sha256(ethers.toUtf8Bytes("analysis"));

    await registry.registerHealthRecord(recordHash, recordId);
    await registry.revokeHealthRecord(recordId);

    const current = await registry.getRegistrationById(recordId);
    expect(current.exists).to.equal(true);
    expect(current.revoked).to.equal(true);
    expect(current.recordHash).to.equal(recordHash);
    expect(await registry.isRegistered(recordHash)).to.equal(true);
  });

  it("only allows the deployer to register or revoke records", async function () {
    const { registry, owner, other } = await deployRegistry();
    const recordId = ethers.keccak256(ethers.toUtf8Bytes("record-4"));
    const recordHash = ethers.sha256(ethers.toUtf8Bytes("record"));

    await expect(registry.connect(other).registerHealthRecord(recordHash, recordId))
      .to.be.revertedWith("Only registry owner");
    await registry.connect(owner).registerHealthRecord(recordHash, recordId);
    await expect(registry.connect(other).revokeHealthRecord(recordId))
      .to.be.revertedWith("Only registry owner");
  });
});

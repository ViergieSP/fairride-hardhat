// scripts/deploy.ts
import { network } from "hardhat";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const { ethers, networkName } = await network.create();
  console.log(`Deploying FairRidePlatform ke jaringan: ${networkName}...`);

  const fairRide = await ethers.deployContract("FairRidePlatform");
  await fairRide.waitForDeployment();

  const contractAddress = await fairRide.getAddress();
  const networkInfo = await ethers.provider.getNetwork();

  const artifactPath = path.join(
    process.cwd(),
    "artifacts/contracts/FairRidePlatform.sol/FairRidePlatform.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const deploymentData = {
    contractName: "FairRidePlatform",
    network: networkName,
    chainId: Number(networkInfo.chainId),
    address: contractAddress,
    abi: artifact.abi,
  };

  // 1. Simpan di root
  fs.writeFileSync(
    path.join(process.cwd(), "deployed-contract.json"),
    JSON.stringify(deploymentData, null, 2)
  );

  // 2. Sinkronisasi otomatis ke folder frontend
  const frontendContractDir = path.join(process.cwd(), "frontend/src/contracts");
  fs.mkdirSync(frontendContractDir, { recursive: true });
  fs.writeFileSync(
    path.join(frontendContractDir, "FairRidePlatform.json"),
    JSON.stringify(deploymentData, null, 2)
  );

  console.log("--------------------------------------------------");
  console.log(`FairRidePlatform Address : ${contractAddress}`);
  console.log(`Chain ID                 : ${networkInfo.chainId}`);
  console.log("ABI & Address tersinkron ke frontend/src/contracts/FairRidePlatform.json");
  console.log("--------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
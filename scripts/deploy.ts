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

  console.log("--------------------------------------------------");
  console.log("FairRidePlatform berhasil di-deploy!");
  console.log(`Network  : ${networkName}`);
  console.log(`Chain ID : ${networkInfo.chainId}`);
  console.log(`Address  : ${contractAddress}`);
  console.log(`Policy   : ${await fairRide.getPlatformPolicy()}`);
  console.log("--------------------------------------------------");

  const artifactPath = path.join(
    process.cwd(),
    "artifacts/contracts/FairRidePlatform.sol/FairRidePlatform.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const output = {
    contractName: "FairRidePlatform",
    network: networkName,
    chainId: Number(networkInfo.chainId),
    address: contractAddress,
    abi: artifact.abi,
  };

  fs.writeFileSync(
    path.join(process.cwd(), "deployed-contract.json"),
    JSON.stringify(output, null, 2)
  );
  console.log("Address & ABI disimpan ke ./deployed-contract.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
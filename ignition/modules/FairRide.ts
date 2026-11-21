// ignition/modules/FairRide.ts
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("FairRideModule", (m) => {
  // FairRidePlatform mewarisi RideHailingCore, sehingga cukup deploy FairRidePlatform
  const fairRidePlatform = m.contract("FairRidePlatform");

  return { fairRidePlatform };
});
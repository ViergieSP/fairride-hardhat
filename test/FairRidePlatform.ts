// test/FairRidePlatform.ts
import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("FairRidePlatform", function () {
  it("harus menjalankan alur trip 0% komisi dan menyimpan reputasi driver", async function () {
    const [, passenger, driver] = await ethers.getSigners();
    const fairRide = await ethers.deployContract("FairRidePlatform");
    const fare = ethers.parseEther("0.5");

    // 1. Penumpang request trip
    await expect(
      fairRide.connect(passenger).requestTrip("Stasiun Gambir", "Monas", { value: fare })
    )
      .to.emit(fairRide, "TripRequested")
      .withArgs(1n, passenger.address, fare, "Stasiun Gambir", "Monas");

    // 2. Pengemudi menerima & memulai trip
    await fairRide.connect(driver).acceptTrip(1n);
    await fairRide.connect(driver).startTrip(1n);

    // 3. Penumpang menyelesaikan trip (100% fare masuk ke driver karena 0% komisi)
    await expect(fairRide.connect(passenger).completeTrip(1n)).to.changeEtherBalance(
      ethers,
      driver,
      fare
    );

    // 4. Penumpang memberi rating 5
    await fairRide.connect(passenger).rateDriver(1n, 5);

    const [avgRating, completedTrips, totalEarnings, totalReviews] =
      await fairRide.getDriverReputation(driver.address);

    expect(avgRating).to.equal(500n); // 5.00 bintang dalam skala 100
    expect(completedTrips).to.equal(1n);
    expect(totalEarnings).to.equal(fare);
    expect(totalReviews).to.equal(1n);
  });
});
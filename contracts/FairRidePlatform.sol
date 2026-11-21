// SPDX-License-Identifier: MIT
pragma solidity ^0.8.7;

import "./RideHailingCore.sol";

/**
 * @title FairRidePlatform
 * @dev Kontrak Turunan: Menerapkan Inheritance dan Override.
 * Mengubah model menjadi 0% komisi P2P dan profil reputasi on-chain yang akurat.
 */
contract FairRidePlatform is RideHailingCore {
    struct DriverProfile {
        uint256 totalTripsCompleted;
        uint256 totalRatingScore;
        uint256 totalEarnings;
        uint256 ratingCount;
    }

    mapping(address => DriverProfile) public drivers;
    mapping(uint256 => bool) public isTripRated;

    event DriverRated(
        uint256 indexed tripId,
        address indexed driver,
        uint8 rating
    );

    function calculatePlatformCut(
        uint256 /* _fare */
    ) public pure override returns (uint256) {
        return 0;
    }

    function calculateCancellationPenalty(
        uint256 /* _fare */
    ) public pure override returns (uint256) {
        return 0;
    }

    function getPlatformPolicy() public pure override returns (string memory) {
        return
            "Sistem Cerdas P2P: 0% Komisi Platform, 100% Hak Milik Pengemudi, Escrow Otomatis Terdesentralisasi!";
    }

    function _onTripCompleted(
        address _driver,
        uint256 _payout
    ) internal override {
        DriverProfile storage profile = drivers[_driver];
        profile.totalTripsCompleted += 1;
        profile.totalEarnings += _payout;
    }

    function rateDriver(
        uint256 _tripId,
        uint8 _rating
    ) external onlyPassenger(_tripId) inStatus(_tripId, TripStatus.Completed) {
        require(
            !isTripRated[_tripId],
            "Perjalanan ini sudah pernah diberi rating!"
        );
        require(
            _rating >= 1 && _rating <= 5,
            "Rating harus berada pada skala 1 sampai 5!"
        );

        address driverAddr = trips[_tripId].driver;
        isTripRated[_tripId] = true;

        DriverProfile storage profile = drivers[driverAddr];
        profile.ratingCount += 1;
        profile.totalRatingScore += _rating;

        emit DriverRated(_tripId, driverAddr, _rating);
    }

    function getDriverReputation(
        address _driver
    )
        external
        view
        returns (
            uint256 averageRating,
            uint256 completedTrips,
            uint256 totalEarnings,
            uint256 totalReviews
        )
    {
        DriverProfile memory profile = drivers[_driver];
        uint256 avg = 0;
        if (profile.ratingCount > 0) {
            avg = (profile.totalRatingScore * 100) / profile.ratingCount; // Skala 100 (misal: 450 = 4.5 bintang)
        }
        return (
            avg,
            profile.totalTripsCompleted,
            profile.totalEarnings,
            profile.ratingCount
        );
    }
}

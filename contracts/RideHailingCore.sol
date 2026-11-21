// SPDX-License-Identifier: MIT
pragma solidity ^0.8.7;

/**
 * @title RideHailingCore
 * @dev Kontrak Induk: Pengelolaan siklus hidup pesanan, escrow ETH,
 * dan logika komisi konvensional.
 */
contract RideHailingCore {
    address payable public platformOwner;

    enum TripStatus {
        Created,
        Accepted,
        InProgress,
        Completed,
        Cancelled
    }

    struct Trip {
        uint256 tripId;
        address payable passenger;
        address payable driver;
        uint256 fare;
        string pickupLocation;
        string destination;
        TripStatus status;
    }

    uint256 public tripCounter;
    mapping(uint256 => Trip) public trips;

    event TripRequested(
        uint256 indexed tripId,
        address indexed passenger,
        uint256 fare,
        string pickup,
        string dest
    );
    event TripAccepted(uint256 indexed tripId, address indexed driver);
    event TripStarted(uint256 indexed tripId);
    event TripCompleted(
        uint256 indexed tripId,
        address indexed driver,
        uint256 driverPayout
    );
    event TripCancelled(
        uint256 indexed tripId,
        address indexed passenger,
        uint256 refundAmount
    );
    event PlatformFeeWithdrawn(address indexed owner, uint256 amount);

    constructor() {
        platformOwner = payable(msg.sender);
    }

    modifier onlyPassenger(uint256 _tripId) {
        require(
            msg.sender == trips[_tripId].passenger,
            "Akses Ditolak: Anda bukan Penumpang pesanan ini!"
        );
        _;
    }

    modifier onlyDriver(uint256 _tripId) {
        require(
            msg.sender == trips[_tripId].driver,
            "Akses Ditolak: Anda bukan Pengemudi pesanan ini!"
        );
        _;
    }

    modifier inStatus(uint256 _tripId, TripStatus _expectedStatus) {
        require(
            trips[_tripId].status == _expectedStatus,
            "Status pesanan tidak valid untuk aksi ini!"
        );
        _;
    }

    function calculatePlatformCut(
        uint256 _fare
    ) public pure virtual returns (uint256) {
        return (_fare * 20) / 100; // Komisi konvensional 20%
    }

    function calculateCancellationPenalty(
        uint256 _fare
    ) public pure virtual returns (uint256) {
        return (_fare * 10) / 100; // Denda konvensional 10%
    }

    function getPlatformPolicy() public pure virtual returns (string memory) {
        return
            "Sistem Konvensional: Potongan komisi platform 20%, denda pembatalan 10%.";
    }

    function requestTrip(
        string memory _pickup,
        string memory _destination
    ) external payable returns (uint256) {
        require(
            msg.value > 0,
            "Tarif perjalanan harus lebih besar dari 0 ETH!"
        );

        tripCounter++;
        trips[tripCounter] = Trip({
            tripId: tripCounter,
            passenger: payable(msg.sender),
            driver: payable(address(0)),
            fare: msg.value,
            pickupLocation: _pickup,
            destination: _destination,
            status: TripStatus.Created
        });

        emit TripRequested(
            tripCounter,
            msg.sender,
            msg.value,
            _pickup,
            _destination
        );
        return tripCounter;
    }

    function acceptTrip(
        uint256 _tripId
    ) external inStatus(_tripId, TripStatus.Created) {
        require(
            msg.sender != trips[_tripId].passenger,
            "Penumpang dilarang mengambil orderannya sendiri!"
        );

        trips[_tripId].driver = payable(msg.sender);
        trips[_tripId].status = TripStatus.Accepted;

        emit TripAccepted(_tripId, msg.sender);
    }

    function startTrip(
        uint256 _tripId
    ) external onlyDriver(_tripId) inStatus(_tripId, TripStatus.Accepted) {
        trips[_tripId].status = TripStatus.InProgress;
        emit TripStarted(_tripId);
    }

    function _onTripCompleted(
        address _driver,
        uint256 _payout
    ) internal virtual {}

    function completeTrip(
        uint256 _tripId
    ) external onlyPassenger(_tripId) inStatus(_tripId, TripStatus.InProgress) {
        Trip storage trip = trips[_tripId];
        trip.status = TripStatus.Completed;

        uint256 platformCut = calculatePlatformCut(trip.fare);
        uint256 driverPayout = trip.fare - platformCut;

        _onTripCompleted(trip.driver, driverPayout);

        (bool success, ) = trip.driver.call{value: driverPayout}("");
        require(success, "Gagal mencairkan dana ke Pengemudi!");

        emit TripCompleted(_tripId, trip.driver, driverPayout);
    }

    function cancelTrip(uint256 _tripId) external onlyPassenger(_tripId) {
        Trip storage trip = trips[_tripId];
        require(
            trip.status == TripStatus.Created ||
                trip.status == TripStatus.Accepted,
            "Pesanan sudah berjalan atau selesai, tidak dapat dibatalkan!"
        );

        TripStatus previousStatus = trip.status;
        trip.status = TripStatus.Cancelled;

        uint256 penalty = 0;

        if (previousStatus == TripStatus.Accepted) {
            penalty = calculateCancellationPenalty(trip.fare);
        }

        uint256 refundAmount = trip.fare - penalty;

        (bool refundSuccess, ) = trip.passenger.call{value: refundAmount}("");
        require(refundSuccess, "Pengembalian dana (refund) gagal!");

        if (penalty > 0 && trip.driver != address(0)) {
            (bool penaltySuccess, ) = trip.driver.call{value: penalty}("");
            require(
                penaltySuccess,
                "Transfer kompensasi penalti ke driver gagal!"
            );
        }

        emit TripCancelled(_tripId, trip.passenger, refundAmount);
    }

    function withdrawPlatformFees() external {
        require(
            msg.sender == platformOwner,
            "Hanya pemilik platform yang dapat menarik dana komisi!"
        );
        uint256 balance = address(this).balance;
        require(balance > 0, "Tidak ada saldo komisi yang tersedia!");

        (bool success, ) = platformOwner.call{value: balance}("");
        require(success, "Penarikan saldo komisi gagal!");

        emit PlatformFeeWithdrawn(platformOwner, balance);
    }
}

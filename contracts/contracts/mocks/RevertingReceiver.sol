// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ITramaEscrowLike {
    function acceptWorkTerms(uint256 workId, uint32 expectedTermsVersion) external;
    function submitWorkEvidence(uint256 workId, string calldata evidenceUri) external;
    function approveWork(
        uint256 workId,
        address expectedCollaborator,
        uint256 expectedAmount,
        uint32 expectedTermsVersion
    ) external returns (uint256);
}

/**
 * @notice Contrato auxiliar de prueba para verificar:
 *         1) Fallo de transferencia nativa (rejectReceive = true).
 *         2) Intento de reentrada concurrente durante el cobro (attemptReentrancy = true).
 */
contract RevertingOrReentrantCollaborator {
    ITramaEscrowLike public target;
    bool public rejectReceive;
    bool public attemptReentrancy;
    uint256 public attackWorkId;
    uint256 public attackAmount;
    uint32 public attackVersion;

    constructor(address target_, bool rejectReceive_, bool attemptReentrancy_) {
        target = ITramaEscrowLike(target_);
        rejectReceive = rejectReceive_;
        attemptReentrancy = attemptReentrancy_;
    }

    function acceptAndSubmit(uint256 workId, uint32 version, string calldata uri) external {
        target.acceptWorkTerms(workId, version);
        target.submitWorkEvidence(workId, uri);
    }

    function configureAttack(uint256 workId, uint256 amount, uint32 version) external {
        attackWorkId = workId;
        attackAmount = amount;
        attackVersion = version;
    }

    receive() external payable {
        if (attemptReentrancy) {
            target.approveWork(attackWorkId, address(this), attackAmount, attackVersion);
        }
        if (rejectReceive) {
            revert("Collaborator wallet rejected AVAX");
        }
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/**
 * @title TramaCredentialsAndEscrow
 * @notice Acuerdos de trabajo profesional, reserva de fondos por trabajo (escrow en AVAX o ERC-20),
 *         aprobación con liquidación atómica del pago y emisión de Acreditación Profesional
 *         Soulbound (ERC-721 no transferible + EIP-5192) revocable con motivo conservando historial.
 */
contract TramaCredentialsAndEscrow is ERC721, AccessControl, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Strings for uint256;
    using Strings for address;

    bytes32 public constant ORGANIZER_ROLE = keccak256("ORGANIZER_ROLE");
    bytes32 public constant APPROVER_ROLE = keccak256("APPROVER_ROLE");
    bytes4 private constant _INTERFACE_ID_ERC5192 = 0xb45a3c0e;

    enum WorkStatus {
        Created,
        Accepted,
        Submitted,
        Approved,
        Cancelled
    }

    struct WorkOrder {
        uint256 workId;
        string eventCode;
        string eventTitle;
        string issuerOrgName;
        string roleName;
        string conditionsSummary;
        address issuer;
        address collaborator;
        bool isPaid;
        address paymentToken; // address(0) = AVAX nativo, otro = ERC-20 (ej. USDC Fuji / tUSD)
        uint256 agreedAmount;
        uint256 escrowedAmount;
        uint32 termsVersion;
        uint32 acceptedTermsVersion;
        string evidenceUri;
        WorkStatus status;
        bool paymentSettled;
        uint256 credentialId;
        address approvedBy;
        uint64 createdAt;
        uint64 acceptedAt;
        uint64 submittedAt;
        uint64 approvedAt;
        uint64 paidAt;
        uint64 createdBlock;
        uint64 fundedBlock;
        uint64 acceptedBlock;
        uint64 submittedBlock;
        uint64 approvedBlock;
    }

    struct CredentialRecord {
        uint256 credentialId;
        uint256 workId;
        string eventCode;
        string eventTitle;
        string issuerOrgName;
        string roleName;
        address issuer;
        address approvedBy;
        address holder;
        string evidenceUri;
        uint64 issuedAt;
        uint64 issuedBlock;
        bool revoked;
        uint64 revokedAt;
        uint64 revokedBlock;
        address revokedBy;
        string revocationReason;
    }

    struct CredentialHistoryEntry {
        string action; // "ISSUED" o "REVOKED"
        address actor;
        string detail;
        uint64 timestamp;
        uint64 blockNumber;
    }

    uint256 private _nextWorkId = 1;
    uint256 private _nextCredentialId = 1;

    mapping(uint256 => WorkOrder) private _works;
    mapping(uint256 => CredentialRecord) private _credentials;
    mapping(uint256 => CredentialHistoryEntry[]) private _credentialHistory;

    // ─── Custom Errors ───────────────────────────────────────────────────────
    error InvalidCollaborator();
    error EmptyField(string fieldName);
    error InvalidPaymentConfiguration();
    error WorkNotFound(uint256 workId);
    error InvalidWorkState(uint256 workId, WorkStatus currentStatus);
    error OnlyAssignedCollaborator(address caller, address expectedCollaborator);
    error TermsVersionMismatch(uint32 currentVersion, uint32 providedVersion);
    error TermsNotAccepted(uint256 workId, uint32 currentVersion, uint32 acceptedVersion);
    error EvidenceNotSubmitted(uint256 workId);
    error WorkAlreadyApprovedOrPaid(uint256 workId);
    error AgreementParametersMismatch(uint256 workId);
    error InsufficientEscrowDeposit(uint256 provided, uint256 requiredAmount);
    error InsufficientEscrowFunds(uint256 workId, uint256 escrowed, uint256 requiredAmount);
    error NativePaymentTransferFailed(address recipient, uint256 amount);
    error EscrowRefundFailed(address recipient, uint256 amount);
    error CredentialNotFound(uint256 credentialId);
    error CredentialNonTransferable(uint256 credentialId);
    error CredentialBurnDisabled(uint256 credentialId);
    error CredentialAlreadyRevoked(uint256 credentialId);

    // ─── Events ──────────────────────────────────────────────────────────────
    event Locked(uint256 tokenId); // EIP-5192 Soulbound standard

    event WorkCreated(
        uint256 indexed workId,
        address indexed issuer,
        address indexed collaborator,
        string roleName,
        bool isPaid,
        address paymentToken,
        uint256 agreedAmount,
        uint32 termsVersion
    );
    event WorkEscrowFunded(
        uint256 indexed workId,
        address indexed funder,
        address paymentToken,
        uint256 amount,
        uint256 totalEscrowed
    );
    event WorkTermsUpdated(
        uint256 indexed workId,
        address indexed collaborator,
        address paymentToken,
        uint256 agreedAmount,
        uint32 newTermsVersion
    );
    event WorkAccepted(
        uint256 indexed workId,
        address indexed collaborator,
        uint32 acceptedTermsVersion,
        uint64 timestamp
    );
    event WorkEvidenceSubmitted(
        uint256 indexed workId,
        address indexed collaborator,
        string evidenceUri,
        uint64 timestamp
    );
    event CredentialIssued(
        uint256 indexed credentialId,
        uint256 indexed workId,
        address indexed holder,
        address issuer,
        address approvedBy,
        string roleName,
        string evidenceUri
    );
    event WorkApprovedAndSettled(
        uint256 indexed workId,
        uint256 indexed credentialId,
        address indexed collaborator,
        address approvedBy,
        bool isPaid,
        address paymentToken,
        uint256 amountPaid
    );
    event CredentialRevoked(
        uint256 indexed credentialId,
        uint256 indexed workId,
        address indexed holder,
        address revokedBy,
        string reason,
        uint64 timestamp
    );

    constructor(address admin) ERC721("TRAMA Acreditaciones Profesionales", "TRMCRED") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ORGANIZER_ROLE, admin);
        _grantRole(APPROVER_ROLE, admin);
    }

    function setApprover(address approver, bool enabled) external onlyRole(ORGANIZER_ROLE) {
        if (enabled) {
            _grantRole(APPROVER_ROLE, approver);
        } else {
            _revokeRole(APPROVER_ROLE, approver);
        }
    }

    function setOrganizer(address organizer, bool enabled) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (enabled) {
            _grantRole(ORGANIZER_ROLE, organizer);
        } else {
            _revokeRole(ORGANIZER_ROLE, organizer);
        }
    }

    // ─── 1. Registro del Trabajo y Reserva Opcional ──────────────────────────

    struct CreateWorkParams {
        string eventCode;
        string eventTitle;
        string issuerOrgName;
        string roleName;
        string conditionsSummary;
        address collaborator;
        bool isPaid;
        address paymentToken;
        uint256 agreedAmount;
        bool fundImmediately;
    }

    function createWorkOrder(CreateWorkParams calldata p)
        external
        payable
        onlyRole(ORGANIZER_ROLE)
        nonReentrant
        returns (uint256 workId)
    {
        if (p.collaborator == address(0)) revert InvalidCollaborator();
        if (bytes(p.roleName).length == 0) revert EmptyField("roleName");
        if (bytes(p.eventTitle).length == 0) revert EmptyField("eventTitle");
        if (bytes(p.issuerOrgName).length == 0) revert EmptyField("issuerOrgName");

        if (!p.isPaid) {
            if (p.agreedAmount != 0 || msg.value != 0) revert InvalidPaymentConfiguration();
        } else {
            if (p.agreedAmount == 0) revert InvalidPaymentConfiguration();
        }

        workId = _nextWorkId++;
        WorkOrder storage w = _works[workId];
        w.workId = workId;
        w.eventCode = p.eventCode;
        w.eventTitle = p.eventTitle;
        w.issuerOrgName = p.issuerOrgName;
        w.roleName = p.roleName;
        w.conditionsSummary = p.conditionsSummary;
        w.issuer = msg.sender;
        w.collaborator = p.collaborator;
        w.isPaid = p.isPaid;
        w.paymentToken = p.isPaid ? p.paymentToken : address(0);
        w.agreedAmount = p.agreedAmount;
        w.termsVersion = 1;
        w.status = WorkStatus.Created;
        w.createdAt = uint64(block.timestamp);
        w.createdBlock = uint64(block.number);

        emit WorkCreated(
            workId,
            msg.sender,
            p.collaborator,
            p.roleName,
            p.isPaid,
            w.paymentToken,
            p.agreedAmount,
            1
        );

        if (p.isPaid && p.fundImmediately) {
            _depositEscrow(w, p.agreedAmount);
        } else if (msg.value != 0) {
            revert InvalidPaymentConfiguration();
        }
    }

    // ─── 2. Reserva de Fondos por Trabajo (Escrow) ───────────────────────────

    function fundWorkEscrow(uint256 workId) external payable onlyRole(ORGANIZER_ROLE) nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (!w.isPaid) revert InvalidPaymentConfiguration();
        if (w.status == WorkStatus.Approved || w.status == WorkStatus.Cancelled || w.paymentSettled) {
            revert InvalidWorkState(workId, w.status);
        }
        if (w.escrowedAmount >= w.agreedAmount) revert InvalidPaymentConfiguration();

        uint256 needed = w.agreedAmount - w.escrowedAmount;
        _depositEscrow(w, needed);
    }

    function _depositEscrow(WorkOrder storage w, uint256 needed) internal {
        if (w.paymentToken == address(0)) {
            if (msg.value != needed) revert InsufficientEscrowDeposit(msg.value, needed);
        } else {
            if (msg.value != 0) revert InvalidPaymentConfiguration();
            uint256 beforeBal = IERC20(w.paymentToken).balanceOf(address(this));
            IERC20(w.paymentToken).safeTransferFrom(msg.sender, address(this), needed);
            uint256 received = IERC20(w.paymentToken).balanceOf(address(this)) - beforeBal;
            if (received < needed) revert InsufficientEscrowDeposit(received, needed);
        }
        w.escrowedAmount += needed;
        w.fundedBlock = uint64(block.number);

        emit WorkEscrowFunded(w.workId, msg.sender, w.paymentToken, needed, w.escrowedAmount);
    }

    // ─── 3. Actualización de Condiciones (Exige Nueva Aceptación) ────────────

    function updateWorkTerms(
        uint256 workId,
        address newCollaborator,
        bool isPaid,
        address newPaymentToken,
        uint256 newAgreedAmount,
        string calldata newConditionsSummary
    ) external onlyRole(ORGANIZER_ROLE) nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (w.status == WorkStatus.Approved || w.status == WorkStatus.Cancelled || w.paymentSettled) {
            revert InvalidWorkState(workId, w.status);
        }
        if (newCollaborator == address(0)) revert InvalidCollaborator();
        if (isPaid && newAgreedAmount == 0) revert InvalidPaymentConfiguration();
        if (!isPaid && newAgreedAmount != 0) revert InvalidPaymentConfiguration();

        // Si existían fondos reservados bajo condiciones previas, devolverlos íntegros al emisor
        if (w.escrowedAmount > 0) {
            uint256 refund = w.escrowedAmount;
            address prevToken = w.paymentToken;
            w.escrowedAmount = 0;
            if (prevToken == address(0)) {
                (bool ok, ) = w.issuer.call{value: refund}("");
                if (!ok) revert EscrowRefundFailed(w.issuer, refund);
            } else {
                IERC20(prevToken).safeTransfer(w.issuer, refund);
            }
        }

        w.collaborator = newCollaborator;
        w.isPaid = isPaid;
        w.paymentToken = isPaid ? newPaymentToken : address(0);
        w.agreedAmount = newAgreedAmount;
        w.conditionsSummary = newConditionsSummary;
        w.termsVersion += 1;
        // acceptedTermsVersion NO se actualiza: invalida la aceptación anterior
        w.status = WorkStatus.Created;
        w.evidenceUri = "";

        emit WorkTermsUpdated(
            workId,
            newCollaborator,
            w.paymentToken,
            newAgreedAmount,
            w.termsVersion
        );
    }

    // ─── 4. Aceptación de Condiciones por el Colaborador ─────────────────────

    function acceptWorkTerms(uint256 workId, uint32 expectedTermsVersion) external nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (msg.sender != w.collaborator) {
            revert OnlyAssignedCollaborator(msg.sender, w.collaborator);
        }
        if (w.status == WorkStatus.Approved || w.status == WorkStatus.Cancelled) {
            revert InvalidWorkState(workId, w.status);
        }
        if (w.termsVersion != expectedTermsVersion) {
            revert TermsVersionMismatch(w.termsVersion, expectedTermsVersion);
        }

        w.acceptedTermsVersion = w.termsVersion;
        w.status = WorkStatus.Accepted;
        w.acceptedAt = uint64(block.timestamp);
        w.acceptedBlock = uint64(block.number);

        emit WorkAccepted(workId, msg.sender, w.termsVersion, uint64(block.timestamp));
    }

    // ─── 5. Entrega de Referencia o Evidencia ────────────────────────────────

    function submitWorkEvidence(uint256 workId, string calldata evidenceUri) external nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (msg.sender != w.collaborator) {
            revert OnlyAssignedCollaborator(msg.sender, w.collaborator);
        }
        if (w.acceptedTermsVersion == 0 || w.acceptedTermsVersion != w.termsVersion) {
            revert TermsNotAccepted(workId, w.termsVersion, w.acceptedTermsVersion);
        }
        if (w.status != WorkStatus.Accepted && w.status != WorkStatus.Submitted) {
            revert InvalidWorkState(workId, w.status);
        }
        if (bytes(evidenceUri).length == 0) revert EmptyField("evidenceUri");

        w.evidenceUri = evidenceUri;
        w.status = WorkStatus.Submitted;
        w.submittedAt = uint64(block.timestamp);
        w.submittedBlock = uint64(block.number);

        emit WorkEvidenceSubmitted(workId, msg.sender, evidenceUri, uint64(block.timestamp));
    }

    // ─── 6. Aprobación Atómica: Emite Acreditación Soulbound + Libera Pago ───

    function approveWork(
        uint256 workId,
        address expectedCollaborator,
        uint256 expectedAmount,
        uint32 expectedTermsVersion
    ) external onlyRole(APPROVER_ROLE) nonReentrant returns (uint256 credentialId) {
        WorkOrder storage w = _getMutableWork(workId);

        if (w.status == WorkStatus.Approved || w.paymentSettled) {
            revert WorkAlreadyApprovedOrPaid(workId);
        }
        if (w.acceptedTermsVersion == 0 || w.acceptedTermsVersion != w.termsVersion) {
            revert TermsNotAccepted(workId, w.termsVersion, w.acceptedTermsVersion);
        }
        if (
            w.collaborator != expectedCollaborator ||
            w.agreedAmount != expectedAmount ||
            w.termsVersion != expectedTermsVersion
        ) {
            revert AgreementParametersMismatch(workId);
        }
        if (w.status != WorkStatus.Submitted || bytes(w.evidenceUri).length == 0) {
            revert EvidenceNotSubmitted(workId);
        }
        if (w.isPaid && w.escrowedAmount < w.agreedAmount) {
            revert InsufficientEscrowFunds(workId, w.escrowedAmount, w.agreedAmount);
        }

        // CEI: Efectos de estado antes de cualquier transferencia externa
        uint64 nowTs = uint64(block.timestamp);
        uint64 nowBlock = uint64(block.number);

        w.status = WorkStatus.Approved;
        w.approvedBy = msg.sender;
        w.approvedAt = nowTs;
        w.approvedBlock = nowBlock;

        uint256 payout = 0;
        if (w.isPaid) {
            payout = w.escrowedAmount;
            w.escrowedAmount = 0;
            w.paymentSettled = true;
            w.paidAt = nowTs;
        }

        // Emisión de Acreditación Profesional Soulbound (no transferible)
        credentialId = _nextCredentialId++;
        w.credentialId = credentialId;

        _credentials[credentialId] = CredentialRecord({
            credentialId: credentialId,
            workId: workId,
            eventCode: w.eventCode,
            eventTitle: w.eventTitle,
            issuerOrgName: w.issuerOrgName,
            roleName: w.roleName,
            issuer: w.issuer,
            approvedBy: msg.sender,
            holder: w.collaborator,
            evidenceUri: w.evidenceUri,
            issuedAt: nowTs,
            issuedBlock: nowBlock,
            revoked: false,
            revokedAt: 0,
            revokedBlock: 0,
            revokedBy: address(0),
            revocationReason: ""
        });

        _credentialHistory[credentialId].push(
            CredentialHistoryEntry({
                action: "ISSUED",
                actor: msg.sender,
                detail: w.evidenceUri,
                timestamp: nowTs,
                blockNumber: nowBlock
            })
        );

        _mint(w.collaborator, credentialId);
        emit Locked(credentialId);

        // Interacción final: liquidación atómica del pago reservado
        if (w.isPaid && payout > 0) {
            if (w.paymentToken == address(0)) {
                (bool ok, ) = w.collaborator.call{value: payout}("");
                if (!ok) revert NativePaymentTransferFailed(w.collaborator, payout);
            } else {
                IERC20(w.paymentToken).safeTransfer(w.collaborator, payout);
            }
        }

        emit CredentialIssued(
            credentialId,
            workId,
            w.collaborator,
            w.issuer,
            msg.sender,
            w.roleName,
            w.evidenceUri
        );
        emit WorkApprovedAndSettled(
            workId,
            credentialId,
            w.collaborator,
            msg.sender,
            w.isPaid,
            w.paymentToken,
            payout
        );
    }

    // ─── 7. Revocación con Motivo y Conservación de Historial (Pago Intacto) ─

    function revokeCredential(uint256 credentialId, string calldata reason)
        external
        onlyRole(ORGANIZER_ROLE)
        nonReentrant
    {
        if (_ownerOf(credentialId) == address(0)) revert CredentialNotFound(credentialId);
        if (bytes(reason).length == 0) revert EmptyField("reason");

        CredentialRecord storage c = _credentials[credentialId];
        if (c.revoked) revert CredentialAlreadyRevoked(credentialId);

        uint64 nowTs = uint64(block.timestamp);
        uint64 nowBlock = uint64(block.number);

        c.revoked = true;
        c.revokedAt = nowTs;
        c.revokedBlock = nowBlock;
        c.revokedBy = msg.sender;
        c.revocationReason = reason;

        _credentialHistory[credentialId].push(
            CredentialHistoryEntry({
                action: "REVOKED",
                actor: msg.sender,
                detail: reason,
                timestamp: nowTs,
                blockNumber: nowBlock
            })
        );

        // Nota explícita de diseño: el pago confirmado en w.paymentSettled jamás se revierte.
        emit CredentialRevoked(credentialId, c.workId, c.holder, msg.sender, reason, nowTs);
    }

    // ─── Restricción Soulbound (ERC-5192) ────────────────────────────────────

    function locked(uint256 tokenId) external view returns (bool) {
        if (_ownerOf(tokenId) == address(0)) revert CredentialNotFound(tokenId);
        return true;
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert CredentialNonTransferable(tokenId);
        }
        if (from != address(0) && to == address(0)) {
            revert CredentialBurnDisabled(tokenId);
        }
        return super._update(to, tokenId, auth);
    }

    function _getMutableWork(uint256 workId) internal view returns (WorkOrder storage w) {
        w = _works[workId];
        if (w.workId == 0) revert WorkNotFound(workId);
    }

    // ─── Vistas Públicas (Sin Necesidad de Conectar Wallet) ──────────────────

    function totalWorks() external view returns (uint256) {
        return _nextWorkId - 1;
    }

    function totalCredentials() external view returns (uint256) {
        return _nextCredentialId - 1;
    }

    function getWork(uint256 workId) external view returns (WorkOrder memory) {
        if (_works[workId].workId == 0) revert WorkNotFound(workId);
        return _works[workId];
    }

    function getAllWorks() external view returns (WorkOrder[] memory list) {
        uint256 total = _nextWorkId - 1;
        list = new WorkOrder[](total);
        for (uint256 i = 1; i <= total; i++) {
            list[i - 1] = _works[i];
        }
    }

    function getWorksByCollaborator(address collaborator)
        external
        view
        returns (WorkOrder[] memory list)
    {
        uint256 total = _nextWorkId - 1;
        uint256 count = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_works[i].collaborator == collaborator) count++;
        }
        list = new WorkOrder[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_works[i].collaborator == collaborator) {
                list[idx++] = _works[i];
            }
        }
    }

    function getCredential(uint256 credentialId) external view returns (CredentialRecord memory) {
        if (_ownerOf(credentialId) == address(0)) revert CredentialNotFound(credentialId);
        return _credentials[credentialId];
    }

    function getCredentialHistory(uint256 credentialId)
        external
        view
        returns (CredentialHistoryEntry[] memory)
    {
        if (_ownerOf(credentialId) == address(0)) revert CredentialNotFound(credentialId);
        return _credentialHistory[credentialId];
    }

    function getCredentialsOfHolder(address holder)
        external
        view
        returns (CredentialRecord[] memory list)
    {
        uint256 total = _nextCredentialId - 1;
        uint256 count = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_credentials[i].holder == holder) count++;
        }
        list = new CredentialRecord[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_credentials[i].holder == holder) {
                list[idx++] = _credentials[i];
            }
        }
    }

    function tokenURI(uint256 credentialId) public view override returns (string memory) {
        if (_ownerOf(credentialId) == address(0)) revert CredentialNotFound(credentialId);
        CredentialRecord memory c = _credentials[credentialId];

        string memory statusText = c.revoked ? "REVOCADA (HISTORIAL CONSERVADO)" : "ACREDITACION VIGENTE";
        string memory badgeColor = c.revoked ? "#F4C56A" : "#42E8B4";

        string memory svg = string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" width="620" height="400" viewBox="0 0 620 400">',
            '<rect width="620" height="400" rx="24" fill="#0B1020"/>',
            '<rect x="16" y="16" width="588" height="368" rx="18" fill="none" stroke="', badgeColor, '" stroke-opacity="0.5" stroke-width="2"/>',
            '<text x="42" y="64" fill="#F5F7FB" font-family="sans-serif" font-size="24" font-weight="700">TRAMA</text>',
            '<text x="42" y="92" fill="', badgeColor, '" font-family="sans-serif" font-size="13" font-weight="700">', statusText, ' #', credentialId.toString(), '</text>',
            '<text x="42" y="148" fill="#F5F7FB" font-family="sans-serif" font-size="22" font-weight="700">', c.roleName, '</text>',
            '<text x="42" y="182" fill="#F5F7FB" font-family="sans-serif" font-size="15">', c.eventTitle, '</text>',
            '<text x="42" y="214" fill="#9AA6BD" font-family="sans-serif" font-size="13">Emisor: ', c.issuerOrgName, '</text>',
            '<text x="42" y="316" fill="#9AA6BD" font-family="monospace" font-size="11">Titular (Soulbound): ', c.holder.toHexString(), '</text>',
            '<text x="42" y="342" fill="#9AA6BD" font-family="monospace" font-size="11">Aprobado por: ', c.approvedBy.toHexString(), '</text>',
            '</svg>'
        );

        string memory json = string.concat(
            '{"name":"TRAMA Acreditacion: ', c.roleName, ' #', credentialId.toString(),
            '","description":"Acreditacion profesional vinculada al titular (Soulbound EIP-5192) sobre Avalanche.",',
            '"attributes":[{"trait_type":"Funcion","value":"', c.roleName,
            '"},{"trait_type":"Evento","value":"', c.eventTitle,
            '"},{"trait_type":"Organizacion Emisora","value":"', c.issuerOrgName,
            '"},{"trait_type":"Estado","value":"', statusText,
            '"}],"image":"data:image/svg+xml;base64,', Base64.encode(bytes(svg)), '"}'
        );

        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, AccessControl)
        returns (bool)
    {
        return interfaceId == _INTERFACE_ID_ERC5192 || super.supportsInterface(interfaceId);
    }
}

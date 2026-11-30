// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/**
 * @title TramaCredentialsAndEscrow
 * @notice Gestión multi-organización con aislamiento estricto de permisos:
 *         - Cada organización tiene su propio titular raíz (`owner`), gestores (`orgManager`)
 *           y responsables aprobadores (`orgApprover`). No existe super-administrador global
 *           que pueda intervenir organizaciones ajenas.
 *         - Solo el `owner` de una organización puede conceder o revocar permisos de gestor
 *           o aprobador dentro de esa misma organización.
 *         - Un organizador jamás puede modificar condiciones, fondear ni revocar acreditaciones
 *           emitidas por otra organización.
 *         - Solo un aprobador autorizado explícitamente por la organización emisora del trabajo
 *           puede aprobarlo, emitir la Acreditación Profesional Soulbound (EIP-5192) y liberar
 *           atómicamente el pago reservado en custodia.
 */
contract TramaCredentialsAndEscrow is ERC721, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Strings for uint256;
    using Strings for address;

    bytes4 private constant _INTERFACE_ID_ERC5192 = 0xb45a3c0e;

    enum WorkStatus {
        Created,
        Accepted,
        Submitted,
        Approved,
        Cancelled
    }

    struct Organization {
        uint256 orgId;
        string name;
        address owner;
        bool active;
        uint64 createdAt;
        uint64 createdBlock;
    }

    struct WorkOrder {
        uint256 workId;
        uint256 orgId;
        string eventCode;
        string eventTitle;
        string issuerOrgName;
        string roleName;
        string conditionsSummary;
        address issuer;
        address collaborator;
        bool isPaid;
        address paymentToken; // address(0) = AVAX nativo, otro = ERC-20 (USDC Fuji / tUSD)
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
        uint256 orgId;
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

    uint256 private _nextOrgId = 1;
    uint256 private _nextWorkId = 1;
    uint256 private _nextCredentialId = 1;

    mapping(uint256 => Organization) private _organizations;
    mapping(uint256 => mapping(address => bool)) private _orgManagers;
    mapping(uint256 => mapping(address => bool)) private _orgApprovers;

    mapping(uint256 => WorkOrder) private _works;
    mapping(uint256 => CredentialRecord) private _credentials;
    mapping(uint256 => CredentialHistoryEntry[]) private _credentialHistory;

    // ─── Custom Errors ───────────────────────────────────────────────────────
    error InvalidAddress();
    error InvalidCollaborator();
    error EmptyField(string fieldName);
    error OrganizationNotFound(uint256 orgId);
    error OrganizationInactive(uint256 orgId);
    error NotOrganizationOwner(uint256 orgId, address caller);
    error CannotRevokeOrganizationOwner(uint256 orgId, address owner);
    error UnauthorizedOrgManager(uint256 orgId, address caller);
    error UnauthorizedOrgApprover(uint256 orgId, address caller);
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

    event OrganizationRegistered(
        uint256 indexed orgId,
        address indexed owner,
        string name,
        uint64 timestamp
    );
    event OrganizationOwnershipTransferred(
        uint256 indexed orgId,
        address indexed previousOwner,
        address indexed newOwner
    );
    event OrgManagerUpdated(
        uint256 indexed orgId,
        address indexed account,
        bool enabled,
        address indexed grantedBy
    );
    event OrgApproverUpdated(
        uint256 indexed orgId,
        address indexed account,
        bool enabled,
        address indexed grantedBy
    );

    event WorkCreated(
        uint256 indexed workId,
        uint256 indexed orgId,
        address indexed collaborator,
        address issuer,
        string roleName,
        bool isPaid,
        address paymentToken,
        uint256 agreedAmount,
        uint32 termsVersion
    );
    event WorkEscrowFunded(
        uint256 indexed workId,
        uint256 indexed orgId,
        address indexed funder,
        address paymentToken,
        uint256 amount,
        uint256 totalEscrowed
    );
    event WorkTermsUpdated(
        uint256 indexed workId,
        uint256 indexed orgId,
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
        uint256 indexed orgId,
        address holder,
        address issuer,
        address approvedBy,
        string roleName,
        string evidenceUri
    );
    event WorkApprovedAndSettled(
        uint256 indexed workId,
        uint256 indexed credentialId,
        uint256 indexed orgId,
        address collaborator,
        address approvedBy,
        bool isPaid,
        address paymentToken,
        uint256 amountPaid
    );
    event CredentialRevoked(
        uint256 indexed credentialId,
        uint256 indexed workId,
        uint256 indexed orgId,
        address holder,
        address revokedBy,
        string reason,
        uint64 timestamp
    );

    constructor(address initialDemoOrgOwner, string memory initialDemoOrgName)
        ERC721("TRAMA Acreditaciones Profesionales", "TRMCRED")
    {
        if (initialDemoOrgOwner != address(0) && bytes(initialDemoOrgName).length > 0) {
            _createOrganization(initialDemoOrgOwner, initialDemoOrgName);
        }
    }

    // ─── Modificadores y Gestión Aislada por Organización ────────────────────

    modifier onlyOrgOwner(uint256 orgId) {
        Organization storage org = _organizations[orgId];
        if (org.orgId == 0) revert OrganizationNotFound(orgId);
        if (msg.sender != org.owner) revert NotOrganizationOwner(orgId, msg.sender);
        _;
    }

    modifier onlyOrgManager(uint256 orgId) {
        if (!isOrgManager(orgId, msg.sender)) {
            if (_organizations[orgId].orgId == 0) revert OrganizationNotFound(orgId);
            revert UnauthorizedOrgManager(orgId, msg.sender);
        }
        _;
    }

    modifier onlyOrgApprover(uint256 orgId) {
        if (!isOrgApprover(orgId, msg.sender)) {
            if (_organizations[orgId].orgId == 0) revert OrganizationNotFound(orgId);
            revert UnauthorizedOrgApprover(orgId, msg.sender);
        }
        _;
    }

    /**
     * @notice Registra una organización independiente cuya administración queda aislada
     *         exclusivamente bajo `msg.sender`. Permite pruebas reales con cualquier wallet
     *         de organización sin solicitar claves privadas ni permisos globales.
     */
    function registerOrganization(string calldata name)
        external
        nonReentrant
        returns (uint256 orgId)
    {
        if (bytes(name).length == 0) revert EmptyField("name");
        return _createOrganization(msg.sender, name);
    }

    function _createOrganization(address owner_, string memory name_)
        internal
        returns (uint256 orgId)
    {
        orgId = _nextOrgId++;
        _organizations[orgId] = Organization({
            orgId: orgId,
            name: name_,
            owner: owner_,
            active: true,
            createdAt: uint64(block.timestamp),
            createdBlock: uint64(block.number)
        });
        _orgManagers[orgId][owner_] = true;
        _orgApprovers[orgId][owner_] = true;

        emit OrganizationRegistered(orgId, owner_, name_, uint64(block.timestamp));
    }

    /**
     * @notice Únicamente el propietario raíz de `orgId` puede conceder o revocar gestores.
     */
    function setOrgManager(uint256 orgId, address manager, bool enabled)
        external
        onlyOrgOwner(orgId)
    {
        if (manager == address(0)) revert InvalidAddress();
        if (!enabled && manager == _organizations[orgId].owner) {
            revert CannotRevokeOrganizationOwner(orgId, manager);
        }
        _orgManagers[orgId][manager] = enabled;
        emit OrgManagerUpdated(orgId, manager, enabled, msg.sender);
    }

    /**
     * @notice Únicamente el propietario raíz de `orgId` puede conceder o revocar aprobadores.
     */
    function setOrgApprover(uint256 orgId, address approver, bool enabled)
        external
        onlyOrgOwner(orgId)
    {
        if (approver == address(0)) revert InvalidAddress();
        if (!enabled && approver == _organizations[orgId].owner) {
            revert CannotRevokeOrganizationOwner(orgId, approver);
        }
        _orgApprovers[orgId][approver] = enabled;
        emit OrgApproverUpdated(orgId, approver, enabled, msg.sender);
    }

    function transferOrganizationOwnership(uint256 orgId, address newOwner)
        external
        onlyOrgOwner(orgId)
    {
        if (newOwner == address(0)) revert InvalidAddress();
        address prev = _organizations[orgId].owner;
        _organizations[orgId].owner = newOwner;
        _orgManagers[orgId][newOwner] = true;
        _orgApprovers[orgId][newOwner] = true;
        emit OrganizationOwnershipTransferred(orgId, prev, newOwner);
    }

    function isOrgManager(uint256 orgId, address account) public view returns (bool) {
        Organization storage org = _organizations[orgId];
        if (org.orgId == 0 || !org.active) return false;
        return account == org.owner || _orgManagers[orgId][account];
    }

    function isOrgApprover(uint256 orgId, address account) public view returns (bool) {
        Organization storage org = _organizations[orgId];
        if (org.orgId == 0 || !org.active) return false;
        return account == org.owner || _orgApprovers[orgId][account];
    }

    // ─── 1. Registro del Trabajo (Aislado en `p.orgId`) ──────────────────────

    struct CreateWorkParams {
        uint256 orgId;
        string eventCode;
        string eventTitle;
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
        onlyOrgManager(p.orgId)
        nonReentrant
        returns (uint256 workId)
    {
        Organization storage org = _organizations[p.orgId];
        if (!org.active) revert OrganizationInactive(p.orgId);
        if (p.collaborator == address(0)) revert InvalidCollaborator();
        if (bytes(p.roleName).length == 0) revert EmptyField("roleName");
        if (bytes(p.eventTitle).length == 0) revert EmptyField("eventTitle");

        if (!p.isPaid) {
            if (p.agreedAmount != 0 || msg.value != 0) revert InvalidPaymentConfiguration();
        } else {
            if (p.agreedAmount == 0) revert InvalidPaymentConfiguration();
        }

        workId = _nextWorkId++;
        WorkOrder storage w = _works[workId];
        w.workId = workId;
        w.orgId = p.orgId;
        w.eventCode = p.eventCode;
        w.eventTitle = p.eventTitle;
        w.issuerOrgName = org.name;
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
            p.orgId,
            p.collaborator,
            msg.sender,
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

    // ─── 2. Reserva de Fondos por Trabajo (Solo Gestores de `w.orgId`) ───────

    function fundWorkEscrow(uint256 workId) external payable nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (!isOrgManager(w.orgId, msg.sender)) {
            revert UnauthorizedOrgManager(w.orgId, msg.sender);
        }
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

        emit WorkEscrowFunded(w.workId, w.orgId, msg.sender, w.paymentToken, needed, w.escrowedAmount);
    }

    // ─── 3. Actualización de Condiciones (Solo Gestores de `w.orgId`) ────────

    function updateWorkTerms(
        uint256 workId,
        address newCollaborator,
        bool isPaid,
        address newPaymentToken,
        uint256 newAgreedAmount,
        string calldata newConditionsSummary
    ) external nonReentrant {
        WorkOrder storage w = _getMutableWork(workId);
        if (!isOrgManager(w.orgId, msg.sender)) {
            revert UnauthorizedOrgManager(w.orgId, msg.sender);
        }
        if (w.status == WorkStatus.Approved || w.status == WorkStatus.Cancelled || w.paymentSettled) {
            revert InvalidWorkState(workId, w.status);
        }
        if (newCollaborator == address(0)) revert InvalidCollaborator();
        if (isPaid && newAgreedAmount == 0) revert InvalidPaymentConfiguration();
        if (!isPaid && newAgreedAmount != 0) revert InvalidPaymentConfiguration();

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
        w.status = WorkStatus.Created;
        w.evidenceUri = "";

        emit WorkTermsUpdated(
            workId,
            w.orgId,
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

    // ─── 6. Aprobación Atómica (Solo Aprobadores de `w.orgId`) ───────────────

    function approveWork(
        uint256 workId,
        address expectedCollaborator,
        uint256 expectedAmount,
        uint32 expectedTermsVersion
    ) external nonReentrant returns (uint256 credentialId) {
        WorkOrder storage w = _getMutableWork(workId);

        if (!isOrgApprover(w.orgId, msg.sender)) {
            revert UnauthorizedOrgApprover(w.orgId, msg.sender);
        }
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

        credentialId = _nextCredentialId++;
        w.credentialId = credentialId;

        _credentials[credentialId] = CredentialRecord({
            credentialId: credentialId,
            workId: workId,
            orgId: w.orgId,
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
            w.orgId,
            w.collaborator,
            w.issuer,
            msg.sender,
            w.roleName,
            w.evidenceUri
        );
        emit WorkApprovedAndSettled(
            workId,
            credentialId,
            w.orgId,
            w.collaborator,
            msg.sender,
            w.isPaid,
            w.paymentToken,
            payout
        );
    }

    // ─── 7. Revocación Aislada por Organización (`c.orgId`) ──────────────────

    function revokeCredential(uint256 credentialId, string calldata reason) external nonReentrant {
        if (_ownerOf(credentialId) == address(0)) revert CredentialNotFound(credentialId);

        CredentialRecord storage c = _credentials[credentialId];
        if (!isOrgManager(c.orgId, msg.sender)) {
            revert UnauthorizedOrgManager(c.orgId, msg.sender);
        }
        if (bytes(reason).length == 0) revert EmptyField("reason");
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

        emit CredentialRevoked(credentialId, c.workId, c.orgId, c.holder, msg.sender, reason, nowTs);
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

    // ─── Vistas Públicas ─────────────────────────────────────────────────────

    function totalOrganizations() external view returns (uint256) {
        return _nextOrgId - 1;
    }

    function totalWorks() external view returns (uint256) {
        return _nextWorkId - 1;
    }

    function totalCredentials() external view returns (uint256) {
        return _nextCredentialId - 1;
    }

    function getOrganization(uint256 orgId) external view returns (Organization memory) {
        if (_organizations[orgId].orgId == 0) revert OrganizationNotFound(orgId);
        return _organizations[orgId];
    }

    function getAllOrganizations() external view returns (Organization[] memory list) {
        uint256 total = _nextOrgId - 1;
        list = new Organization[](total);
        for (uint256 i = 1; i <= total; i++) {
            list[i - 1] = _organizations[i];
        }
    }

    function getOrganizationsForAccount(address account)
        external
        view
        returns (Organization[] memory list)
    {
        uint256 total = _nextOrgId - 1;
        uint256 count = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (isOrgManager(i, account) || isOrgApprover(i, account)) count++;
        }
        list = new Organization[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (isOrgManager(i, account) || isOrgApprover(i, account)) {
                list[idx++] = _organizations[i];
            }
        }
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

    function getWorksByOrganization(uint256 orgId)
        external
        view
        returns (WorkOrder[] memory list)
    {
        uint256 total = _nextWorkId - 1;
        uint256 count = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_works[i].orgId == orgId) count++;
        }
        list = new WorkOrder[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_works[i].orgId == orgId) {
                list[idx++] = _works[i];
            }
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
            '<text x="42" y="214" fill="#9AA6BD" font-family="sans-serif" font-size="13">Emisor (Org #', c.orgId.toString(), '): ', c.issuerOrgName, '</text>',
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
            '"},{"trait_type":"Org ID","value":', c.orgId.toString(),
            '},{"trait_type":"Estado","value":"', statusText,
            '"}],"image":"data:image/svg+xml;base64,', Base64.encode(bytes(svg)), '"}'
        );

        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721)
        returns (bool)
    {
        return interfaceId == _INTERFACE_ID_ERC5192 || super.supportsInterface(interfaceId);
    }
}

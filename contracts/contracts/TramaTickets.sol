// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/**
 * @title TramaTickets
 * @notice Gestión on-chain de entradas coleccionables (General y VIP), control de ingreso único,
 *         alertas de llegada VIP para atención en sala y sellos de experiencias acreditadas
 *         por operadores autorizados sobre Avalanche C-Chain / Fuji.
 */
contract TramaTickets is ERC721, AccessControl, ReentrancyGuard {
    using Strings for uint256;
    using Strings for address;

    bytes32 public constant ORGANIZER_ROLE = keccak256("ORGANIZER_ROLE");
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");

    enum TicketTier {
        GENERAL,
        VIP
    }

    struct EventInfo {
        string eventCode;
        string title;
        string organizerName;
        string venueAndDate;
        uint256 generalPriceWei;
        uint256 vipPriceWei;
        bool active;
    }

    struct ExperienceDefinition {
        uint8 id;
        string code;
        string title;
        string description;
        bool vipOnly;
        bool active;
    }

    struct ExperienceStamp {
        uint8 experienceId;
        bool completed;
        uint64 completedAt;
        uint64 txBlock;
        address operator;
    }

    struct TicketData {
        uint256 ticketId;
        address owner;
        TicketTier tier;
        bool isDemoFreeEmission;
        bool checkedIn;
        uint64 mintedAt;
        uint64 mintBlock;
        uint64 checkedInAt;
        uint64 checkInBlock;
        address checkedInBy;
        bool vipAttended;
        uint64 vipAttendedAt;
        address vipAttendedBy;
        string vipAttentionNote;
        uint8 experiencesCount;
    }

    EventInfo public eventInfo;
    uint256 private _nextTicketId = 1;
    uint8 public totalExperiences;

    mapping(uint8 => ExperienceDefinition) private _experiences;
    mapping(uint256 => TicketData) private _tickets;
    mapping(uint256 => mapping(uint8 => ExperienceStamp)) private _stamps;
    uint256[] private _vipArrivalIds;

    error EventInactive();
    error InvalidPaymentAmount(uint256 sent, uint256 requiredAmount);
    error TicketNotFound(uint256 ticketId);
    error TicketAlreadyUsed(uint256 ticketId, uint64 usedAt, address operator);
    error TicketNotCheckedIn(uint256 ticketId);
    error InvalidExperience(uint8 experienceId);
    error VipTierRequired(uint256 ticketId, uint8 experienceId);
    error ExperienceAlreadyValidated(uint256 ticketId, uint8 experienceId);
    error VipArrivalNotRegistered(uint256 ticketId);

    event TicketIssued(
        uint256 indexed ticketId,
        address indexed attendee,
        TicketTier tier,
        bool isDemoFreeEmission,
        uint64 timestamp
    );
    event EntryValidated(
        uint256 indexed ticketId,
        address indexed attendee,
        TicketTier tier,
        address indexed operator,
        uint64 timestamp
    );
    event VipArrivalRegistered(
        uint256 indexed ticketId,
        address indexed attendee,
        address indexed operator,
        uint64 timestamp
    );
    event VipArrivalAttended(
        uint256 indexed ticketId,
        address indexed staff,
        string note,
        uint64 timestamp
    );
    event ExperienceValidated(
        uint256 indexed ticketId,
        address indexed attendee,
        uint8 indexed experienceId,
        string experienceTitle,
        address operator,
        uint64 timestamp
    );

    constructor(
        address admin,
        string memory eventCode_,
        string memory title_,
        string memory organizerName_,
        string memory venueAndDate_
    ) ERC721("TRAMA Accesos y Experiencias", "TRMPASS") {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ORGANIZER_ROLE, admin);
        _grantRole(OPERATOR_ROLE, admin);
        _setRoleAdmin(OPERATOR_ROLE, ORGANIZER_ROLE);

        eventInfo = EventInfo({
            eventCode: eventCode_,
            title: title_,
            organizerName: organizerName_,
            venueAndDate: venueAndDate_,
            generalPriceWei: 0, // Emisión gratuita de demostración en Fuji Testnet
            vipPriceWei: 0,     // Emisión gratuita de demostración en Fuji Testnet
            active: true
        });

        _addExperience("FORO_PRINCIPAL", " Escenario Principal y Foro Sonoro", "Acceso acreditado a las sesiones generales del encuentro.", false);
        _addExperience("VIP_SOUNDCHECK", "Soundcheck y Backstage Tecnico", "Recorrido guiado junto a direccion tecnica antes de apertura.", true);
        _addExperience("VIP_LOUNGE", "Lounge Dorado y Encuentro con Artistas", "Recepcion preferencial y conversacion intima post-show.", true);
    }

    function _addExperience(
        string memory code_,
        string memory title_,
        string memory description_,
        bool vipOnly_
    ) internal {
        uint8 newId = ++totalExperiences;
        _experiences[newId] = ExperienceDefinition({
            id: newId,
            code: code_,
            title: title_,
            description: description_,
            vipOnly: vipOnly_,
            active: true
        });
    }

    function addExperience(
        string calldata code_,
        string calldata title_,
        string calldata description_,
        bool vipOnly_
    ) external onlyRole(ORGANIZER_ROLE) {
        _addExperience(code_, title_, description_, vipOnly_);
    }

    function setOperator(address operator, bool enabled) external onlyRole(ORGANIZER_ROLE) {
        if (enabled) {
            _grantRole(OPERATOR_ROLE, operator);
        } else {
            _revokeRole(OPERATOR_ROLE, operator);
        }
    }

    /**
     * @notice Obtiene una entrada General o VIP para el evento de demostración.
     */
    function claimTicket(TicketTier tier) external payable nonReentrant returns (uint256 ticketId) {
        return _issueTicket(msg.sender, tier, true);
    }

    /**
     * @notice Emisión directa por la organización para asistentes invitados o carga de demo.
     */
    function issueTicketFor(address attendee, TicketTier tier)
        external
        onlyRole(ORGANIZER_ROLE)
        nonReentrant
        returns (uint256 ticketId)
    {
        return _issueTicket(attendee, tier, false);
    }

    function _issueTicket(address attendee, TicketTier tier, bool checkPrice)
        internal
        returns (uint256 ticketId)
    {
        if (!eventInfo.active) revert EventInactive();

        uint256 requiredPrice = tier == TicketTier.VIP
            ? eventInfo.vipPriceWei
            : eventInfo.generalPriceWei;

        if (checkPrice && msg.value != requiredPrice) {
            revert InvalidPaymentAmount(msg.value, requiredPrice);
        }

        ticketId = _nextTicketId++;
        _mint(attendee, ticketId);

        bool isDemoFree = (requiredPrice == 0);
        _tickets[ticketId] = TicketData({
            ticketId: ticketId,
            owner: attendee,
            tier: tier,
            isDemoFreeEmission: isDemoFree,
            checkedIn: false,
            mintedAt: uint64(block.timestamp),
            mintBlock: uint64(block.number),
            checkedInAt: 0,
            checkInBlock: 0,
            checkedInBy: address(0),
            vipAttended: false,
            vipAttendedAt: 0,
            vipAttendedBy: address(0),
            vipAttentionNote: "",
            experiencesCount: 0
        });

        emit TicketIssued(ticketId, attendee, tier, isDemoFree, uint64(block.timestamp));
    }

    /**
     * @notice Valida el ingreso al evento por única vez. Si es VIP, notifica llegada VIP al panel.
     */
    function validateEntry(uint256 ticketId) external onlyRole(OPERATOR_ROLE) nonReentrant {
        address holder = _ownerOf(ticketId);
        if (holder == address(0)) revert TicketNotFound(ticketId);

        TicketData storage t = _tickets[ticketId];
        if (t.checkedIn) {
            revert TicketAlreadyUsed(ticketId, t.checkedInAt, t.checkedInBy);
        }

        t.checkedIn = true;
        t.checkedInAt = uint64(block.timestamp);
        t.checkInBlock = uint64(block.number);
        t.checkedInBy = msg.sender;
        t.owner = holder;

        emit EntryValidated(ticketId, holder, t.tier, msg.sender, uint64(block.timestamp));

        if (t.tier == TicketTier.VIP) {
            _vipArrivalIds.push(ticketId);
            emit VipArrivalRegistered(ticketId, holder, msg.sender, uint64(block.timestamp));
        }
    }

    /**
     * @notice Acredita una experiencia realizada. Impide que una entrada General use beneficios VIP.
     */
    function validateExperience(uint256 ticketId, uint8 experienceId)
        external
        onlyRole(OPERATOR_ROLE)
        nonReentrant
    {
        address holder = _ownerOf(ticketId);
        if (holder == address(0)) revert TicketNotFound(ticketId);

        TicketData storage t = _tickets[ticketId];
        if (!t.checkedIn) revert TicketNotCheckedIn(ticketId);

        ExperienceDefinition memory exp = _experiences[experienceId];
        if (!exp.active || experienceId == 0) revert InvalidExperience(experienceId);

        if (exp.vipOnly && t.tier != TicketTier.VIP) {
            revert VipTierRequired(ticketId, experienceId);
        }

        if (_stamps[ticketId][experienceId].completed) {
            revert ExperienceAlreadyValidated(ticketId, experienceId);
        }

        _stamps[ticketId][experienceId] = ExperienceStamp({
            experienceId: experienceId,
            completed: true,
            completedAt: uint64(block.timestamp),
            txBlock: uint64(block.number),
            operator: msg.sender
        });
        t.experiencesCount += 1;

        emit ExperienceValidated(
            ticketId,
            holder,
            experienceId,
            exp.title,
            msg.sender,
            uint64(block.timestamp)
        );
    }

    /**
     * @notice Registra atención personalizada en el panel del organizador para una llegada VIP.
     */
    function acknowledgeVipArrival(uint256 ticketId, string calldata note) external nonReentrant {
        if (!hasRole(ORGANIZER_ROLE, msg.sender) && !hasRole(OPERATOR_ROLE, msg.sender)) {
            revert AccessControlUnauthorizedAccount(msg.sender, OPERATOR_ROLE);
        }
        TicketData storage t = _tickets[ticketId];
        if (_ownerOf(ticketId) == address(0)) revert TicketNotFound(ticketId);
        if (!t.checkedIn || t.tier != TicketTier.VIP) revert VipArrivalNotRegistered(ticketId);

        t.vipAttended = true;
        t.vipAttendedAt = uint64(block.timestamp);
        t.vipAttendedBy = msg.sender;
        t.vipAttentionNote = note;

        emit VipArrivalAttended(ticketId, msg.sender, note, uint64(block.timestamp));
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        address previousOwner = super._update(to, tokenId, auth);
        if (to != address(0) && _tickets[tokenId].ticketId != 0) {
            _tickets[tokenId].owner = to;
        }
        return previousOwner;
    }

    // ─── Vistas de lectura para UI sin localStorage ──────────────────────────

    function totalTickets() external view returns (uint256) {
        return _nextTicketId - 1;
    }

    function getExperiences() external view returns (ExperienceDefinition[] memory list) {
        list = new ExperienceDefinition[](totalExperiences);
        for (uint8 i = 1; i <= totalExperiences; i++) {
            list[i - 1] = _experiences[i];
        }
    }

    function getTicketWithStamps(uint256 ticketId)
        public
        view
        returns (TicketData memory ticket, ExperienceStamp[] memory stamps)
    {
        address holder = _ownerOf(ticketId);
        if (holder == address(0)) revert TicketNotFound(ticketId);

        ticket = _tickets[ticketId];
        ticket.owner = holder;

        stamps = new ExperienceStamp[](totalExperiences);
        for (uint8 i = 1; i <= totalExperiences; i++) {
            stamps[i - 1] = _stamps[ticketId][i];
            stamps[i - 1].experienceId = i;
        }
    }

    function getTicketsOfOwner(address owner) external view returns (TicketData[] memory owned) {
        uint256 total = _nextTicketId - 1;
        uint256 count = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_ownerOf(i) == owner) count++;
        }
        owned = new TicketData[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= total; i++) {
            if (_ownerOf(i) == owner) {
                TicketData memory t = _tickets[i];
                t.owner = owner;
                owned[idx++] = t;
            }
        }
    }

    function getAllTickets() external view returns (TicketData[] memory all) {
        uint256 total = _nextTicketId - 1;
        all = new TicketData[](total);
        for (uint256 i = 1; i <= total; i++) {
            TicketData memory t = _tickets[i];
            t.owner = _ownerOf(i);
            all[i - 1] = t;
        }
    }

    function getVipArrivals() external view returns (TicketData[] memory arrivals) {
        uint256 len = _vipArrivalIds.length;
        arrivals = new TicketData[](len);
        for (uint256 i = 0; i < len; i++) {
            uint256 id = _vipArrivalIds[i];
            TicketData memory t = _tickets[id];
            t.owner = _ownerOf(id);
            arrivals[i] = t;
        }
    }

    function tokenURI(uint256 ticketId) public view override returns (string memory) {
        address holder = _ownerOf(ticketId);
        if (holder == address(0)) revert TicketNotFound(ticketId);

        TicketData memory t = _tickets[ticketId];
        string memory tierLabel = t.tier == TicketTier.VIP ? "ENTRADA VIP" : "ENTRADA GENERAL";
        string memory tierColor = t.tier == TicketTier.VIP ? "#F4C56A" : "#6D4AFF";
        string memory statusLabel = t.checkedIn ? "INGRESO ACREDITADO" : "LISTA PARA INGRESAR";

        string memory svg = string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="380" viewBox="0 0 600 380">',
            '<rect width="600" height="380" rx="24" fill="#0B1020"/>',
            '<rect x="16" y="16" width="568" height="348" rx="18" fill="none" stroke="', tierColor, '" stroke-opacity="0.45" stroke-width="2"/>',
            '<text x="42" y="64" fill="#F5F7FB" font-family="sans-serif" font-size="24" font-weight="700">TRAMA</text>',
            '<text x="42" y="92" fill="', tierColor, '" font-family="sans-serif" font-size="13" font-weight="700">', tierLabel, ' #', ticketId.toString(), '</text>',
            '<text x="42" y="146" fill="#F5F7FB" font-family="sans-serif" font-size="18" font-weight="600">', eventInfo.title, '</text>',
            '<text x="42" y="176" fill="#9AA6BD" font-family="sans-serif" font-size="13">Emisor: ', eventInfo.organizerName, '</text>',
            '<text x="42" y="232" fill="#42E8B4" font-family="sans-serif" font-size="14" font-weight="700">Estado: ', statusLabel, '</text>',
            '<text x="42" y="262" fill="#F5F7FB" font-family="sans-serif" font-size="14">Sellos acreditados: ', uint256(t.experiencesCount).toString(), '</text>',
            '<text x="42" y="328" fill="#9AA6BD" font-family="monospace" font-size="11">Titular: ', holder.toHexString(), '</text>',
            '</svg>'
        );

        string memory json = string.concat(
            '{"name":"TRAMA ', tierLabel, ' #', ticketId.toString(),
            '","description":"Entrada coleccionable verificable en Avalanche. Tu participacion deja huella.",',
            '"attributes":[{"trait_type":"Tipo","value":"', tierLabel,
            '"},{"trait_type":"Ingreso","value":"', statusLabel,
            '"},{"trait_type":"Sellos Realizados","value":', uint256(t.experiencesCount).toString(),
            '},{"trait_type":"Modalidad Demo","value":"', (t.isDemoFreeEmission ? "Emision Gratuita Testnet" : "Pagada"),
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
        return super.supportsInterface(interfaceId);
    }
}

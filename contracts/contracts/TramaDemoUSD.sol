// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/**
 * @title TramaDemoUSD
 * @notice Activo ERC-20 sintético de demostración en Avalanche Fuji (6 decimales)
 *         para probar reservas y liquidación atómica de acuerdos en stablecoin sin
 *         depender de límites diarios de faucets externos. Claramente identificado
 *         como token de prueba ("TRAMA Demo USD").
 */
contract TramaDemoUSD is ERC20, ERC20Permit {
    uint256 public constant MAX_FAUCET_MINT = 5_000 * 10 ** 6;

    error ExceedsDemoMintLimit(uint256 requested, uint256 maxAllowed);

    constructor(address initialRecipient)
        ERC20("TRAMA Demo USD (Testnet)", "tUSD")
        ERC20Permit("TRAMA Demo USD (Testnet)")
    {
        if (initialRecipient != address(0)) {
            _mint(initialRecipient, 50_000 * 10 ** 6);
        }
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /**
     * @notice Emisión abierta acotada para pruebas en Avalanche Fuji Testnet.
     */
    function mintDemo(address to, uint256 amount) external {
        if (amount > MAX_FAUCET_MINT) {
            revert ExceedsDemoMintLimit(amount, MAX_FAUCET_MINT);
        }
        _mint(to, amount);
    }
}

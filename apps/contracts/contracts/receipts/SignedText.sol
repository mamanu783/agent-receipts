// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title SignedText
/// @notice The exact text formats of the approvals people sign: fields joined with `|`, addresses and 32-byte values
/// in lowercase hex, numbers in decimal. The TypeScript side (`texts.ts` in the web app and the agent) writes the
/// same bytes, and both are held to the shared vectors in `test/vectors/texts.json`.
library SignedText {
    function hexAddress(address account) internal pure returns (string memory) {
        return Strings.toHexString(account);
    }

    function hex32(bytes32 value) internal pure returns (string memory) {
        return Strings.toHexString(uint256(value), 32);
    }

    function decimal(uint256 value) internal pure returns (string memory) {
        return Strings.toString(value);
    }

    function join(string[] memory parts) internal pure returns (string memory) {
        if (parts.length == 0) return "";
        bytes memory out = bytes(parts[0]);
        for (uint256 i = 1; i < parts.length; ++i) out = bytes.concat(out, "|", bytes(parts[i]));
        return string(out);
    }
}

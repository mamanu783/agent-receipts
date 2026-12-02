// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Pqc} from "../receipts/Pqc.sol";
import {SignedText} from "../receipts/SignedText.sol";

/// @title PqcVerifyDouble
/// @notice TEST DOUBLE for QoreChain's `pqcVerify` precompile. Tests install its runtime code at 0x…0a01 with
/// `hardhat_setCode`. It accepts only inputs whose digest was recorded after the signature was verified for real in
/// TypeScript, so a contract that rebuilds the wrong signed bytes fails here exactly as it would on chain.
/// Never deploy it to a live network.
contract PqcVerifyDouble {
    mapping(bytes32 digest => bool) private accepted;

    /// @param digest keccak256(abi.encode(pubkey, signature, message)) of an input verified off chain.
    function accept(bytes32 digest) external {
        accepted[digest] = true;
    }

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool) {
        return accepted[keccak256(abi.encode(pubkey, signature, message))];
    }
}

/// @title PqcKeyStatusDouble
/// @notice TEST DOUBLE for the `pqcKeyStatus` precompile at 0x…0a02, set up per account by tests.
/// Never deploy it to a live network.
contract PqcKeyStatusDouble {
    struct Status {
        bool registered;
        uint8 algorithmId;
        bytes pubkey;
        bool possessionProven;
    }

    mapping(address account => Status) private statuses;

    function set(address account, bool registered, uint8 algorithmId, bytes calldata pubkey, bool possessionProven) external {
        statuses[account] = Status(registered, algorithmId, pubkey, possessionProven);
    }

    function pqcKeyStatus(address account) external view returns (bool, uint8, bytes memory, bool) {
        Status storage s = statuses[account];
        return (s.registered, s.algorithmId, s.pubkey, s.possessionProven);
    }
}

/// @title PqcRevertingDouble
/// @notice TEST DOUBLE for a precompile that reverts. Never deploy it to a live network.
contract PqcRevertingDouble {
    fallback() external {
        revert("precompile failed");
    }
}

/// @title PqcHarness
/// @notice TEST HARNESS that exposes the `Pqc` and `SignedText` libraries so each guard is tested on its own.
contract PqcHarness {
    function verify(address signer, string calldata chainId, bytes calldata text, bytes calldata signature) external view returns (bytes32) {
        return Pqc.verify(signer, chainId, text, signature);
    }

    function provenKeyHash(address account) external view returns (bytes32) {
        return Pqc.provenKeyHash(account);
    }

    function format(address a, bytes32 b, uint256 n, string[] calldata parts) external pure returns (string memory, string memory, string memory, string memory) {
        return (SignedText.hexAddress(a), SignedText.hex32(b), SignedText.decimal(n), SignedText.join(parts));
    }
}

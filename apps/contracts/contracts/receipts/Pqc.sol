// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The two post-quantum precompiles QoreChain's EVM provides (`pqcVerify` at 0x…0a01 and
/// `pqcKeyStatus` at 0x…0a02). Their interface is documented in QoreChain's core repository.
interface IPqcPrecompiles {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message) external view returns (bool valid);

    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title Pqc
/// @notice Checks an ML-DSA-87 approval made through QoreX's `signArbitrary`, failing closed: a precompile that is
/// not switched on (it answers an empty success) or that reverts makes the whole call revert.
library Pqc {
    address internal constant VERIFY = address(uint160(0x0a01));
    address internal constant KEY_STATUS = address(uint160(0x0a02));

    uint256 internal constant SIGNATURE_BYTES = 4627;
    uint8 internal constant ML_DSA_87 = 1;
    /// @dev QoreX never signs a text that starts with another QoreChain signing domain, so none is accepted here.
    bytes10 internal constant RESERVED_PREFIX = "qorechain-";

    error BadSignatureLength(uint256 length);
    error ReservedPrefix();
    error KeyNotRegistered();
    error UnsupportedAlgorithm(uint8 algorithmId);
    error PossessionNotProven();
    error BadSignature();
    error PrecompileInactive(address precompile);
    error PrecompileCallFailed(address precompile);

    /// @notice Verifies `signer`'s signature over `"qorechain-msg-v1|" + cosmosChainId + "|" + text` and returns
    /// the hash of the key it was made with. The key must be registered as ML-DSA-87 with proof of possession.
    function verify(address signer, string memory cosmosChainId, bytes memory text, bytes memory signature)
        internal
        view
        returns (bytes32 keyHash)
    {
        if (signature.length != SIGNATURE_BYTES) revert BadSignatureLength(signature.length);
        if (text.length >= 10 && bytes10(_head(text)) == RESERVED_PREFIX) revert ReservedPrefix();

        bytes memory pubkey = _requireProvenKey(signer);
        bytes memory signed = bytes.concat("qorechain-msg-v1|", bytes(cosmosChainId), "|", text);
        bytes memory data = _call(VERIFY, abi.encodeCall(IPqcPrecompiles.pqcVerify, (pubkey, signature, signed)));
        if (!abi.decode(data, (bool))) revert BadSignature();
        return keccak256(pubkey);
    }

    /// @notice The hash of `account`'s registered ML-DSA-87 key, which must have proof of possession.
    function provenKeyHash(address account) internal view returns (bytes32) {
        return keccak256(_requireProvenKey(account));
    }

    function _requireProvenKey(address account) private view returns (bytes memory pubkey) {
        bytes memory data = _call(KEY_STATUS, abi.encodeCall(IPqcPrecompiles.pqcKeyStatus, (account)));
        bool registered;
        uint8 algorithmId;
        bool possessionProven;
        (registered, algorithmId, pubkey, possessionProven) = abi.decode(data, (bool, uint8, bytes, bool));
        if (!registered) revert KeyNotRegistered();
        if (algorithmId != ML_DSA_87) revert UnsupportedAlgorithm(algorithmId);
        if (!possessionProven) revert PossessionNotProven();
    }

    function _call(address precompile, bytes memory input) private view returns (bytes memory data) {
        bool ok;
        (ok, data) = precompile.staticcall(input);
        if (!ok) revert PrecompileCallFailed(precompile);
        if (data.length == 0) revert PrecompileInactive(precompile);
    }

    function _head(bytes memory text) private pure returns (bytes32 head) {
        assembly {
            head := mload(add(text, 32))
        }
    }
}
